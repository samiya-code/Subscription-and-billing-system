import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { seedStore, store } from './store.js';

await seedStore();
const app = express();
const PORT = process.env.PORT || 4000;
const JWT_SECRET = process.env.JWT_SECRET || 'paynest-development-secret-change-me';

app.use(cors({ origin: process.env.CORS_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());
app.use('/api/', rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: 'draft-7' }));

const auth = (roles) => (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    if (roles && !roles.includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
};

const enrichSubscription = (subscription) => ({
  ...subscription,
  customer: store.customers.find((item) => item.id === subscription.customerId),
  plan: store.plans.find((item) => item.id === subscription.planId)
});

app.get('/api/health', (_req, res) => res.json({ status: 'ok', mode: 'demo', database: 'in-memory fallback; PostgreSQL via Prisma' }));

app.post('/api/auth/register', async (req, res) => {
  const { name, email, password, role = 'CUSTOMER' } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: 'Name, email and password are required' });
  if (!['BUSINESS_OWNER', 'DEVELOPER', 'CUSTOMER'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
  if (store.users.some((user) => user.email.toLowerCase() === email.toLowerCase())) return res.status(409).json({ error: 'Email already registered' });
  const user = { id: crypto.randomUUID(), name, email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 10), role };
  store.users.push(user);
  if (role === 'BUSINESS_OWNER') {
    store.businesses.push({ id: crypto.randomUUID(), name: `${name}'s Business`, ownerId: user.id, currency: 'ETB' });
  }
  if (role === 'DEVELOPER') store.developers.push({ id: crypto.randomUUID(), userId: user.id });
  const token = jwt.sign({ sub: user.id, email: user.email, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '8h' });
  res.status(201).json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  const user = store.users.find((item) => item.email.toLowerCase() === String(email || '').toLowerCase());
  if (!user || !(await bcrypt.compare(password || '', user.passwordHash))) return res.status(401).json({ error: 'Invalid email or password' });
  const token = jwt.sign({ sub: user.id, email: user.email, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '8h' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.get('/api/me', auth(), (req, res) => {
  const user = store.users.find((item) => item.id === req.user.sub);
  res.json({ id: user.id, name: user.name, email: user.email, role: user.role });
});

app.get('/api/dashboard', auth(['BUSINESS_OWNER']), (req, res) => {
  const business = store.businesses.find((item) => item.ownerId === req.user.sub) || store.businesses[0];
  const planIds = store.plans.filter((plan) => plan.businessId === business.id).map((plan) => plan.id);
  const subscriptions = store.subscriptions.filter((item) => planIds.includes(item.planId));
  const payments = store.payments.filter((item) => subscriptions.some((sub) => sub.id === item.subscriptionId));
  res.json({
    business,
    totals: {
      plans: planIds.length,
      subscribers: new Set(subscriptions.map((item) => item.customerId)).size,
      active: subscriptions.filter((item) => item.status === 'ACTIVE').length,
      pending: subscriptions.filter((item) => item.status === 'PENDING').length,
      succeeded: payments.filter((item) => item.status === 'SUCCEEDED').length,
      failed: payments.filter((item) => item.status === 'FAILED').length,
      revenue: payments.filter((item) => item.status === 'SUCCEEDED').reduce((sum, item) => sum + item.amount, 0)
    },
    subscriptions: subscriptions.map(enrichSubscription),
    payments: payments.slice().reverse().map((payment) => ({ ...payment, customer: store.customers.find((item) => item.id === payment.customerId) }))
  });
});

app.get('/api/plans', auth(), (req, res) => res.json(store.plans));
app.post('/api/plans', auth(['BUSINESS_OWNER']), (req, res) => {
  const business = store.businesses.find((item) => item.ownerId === req.user.sub) || store.businesses[0];
  const plan = { id: crypto.randomUUID(), businessId: business.id, status: 'ACTIVE', trialDays: 0, currency: 'ETB', billingInterval: 'MONTHLY', ...req.body };
  store.plans.push(plan);
  res.status(201).json(plan);
});
app.patch('/api/plans/:id', auth(['BUSINESS_OWNER']), (req, res) => {
  const index = store.plans.findIndex((item) => item.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: 'Plan not found' });
  store.plans[index] = { ...store.plans[index], ...req.body }; res.json(store.plans[index]);
});
app.delete('/api/plans/:id', auth(['BUSINESS_OWNER']), (req, res) => {
  const index = store.plans.findIndex((item) => item.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: 'Plan not found' });
  if (store.subscriptions.some((item) => item.planId === req.params.id && item.status === 'ACTIVE')) return res.status(409).json({ error: 'Cannot delete a plan with active subscriptions' });
  store.plans.splice(index, 1); res.status(204).end();
});

app.get('/api/customers', auth(['BUSINESS_OWNER']), (_req, res) => res.json(store.customers.map((customer) => ({ ...customer, subscriptions: store.subscriptions.filter((item) => item.customerId === customer.id).map(enrichSubscription) }))));
app.post('/api/customers', auth(['BUSINESS_OWNER']), (req, res) => {
  const business = store.businesses.find((item) => item.ownerId === req.user.sub) || store.businesses[0];
  const customer = { id: crypto.randomUUID(), businessId: business.id, ...req.body };
  store.customers.push(customer); res.status(201).json(customer);
});

app.get('/api/subscriptions', auth(), (_req, res) => res.json(store.subscriptions.map(enrichSubscription)));
app.get('/api/subscriptions/:id', auth(), (req, res) => {
  const subscription = store.subscriptions.find((item) => item.id === req.params.id);
  if (!subscription) return res.status(404).json({ error: 'Subscription not found' });
  res.json(enrichSubscription(subscription));
});
app.post('/api/subscriptions', (req, res) => {
  const plan = store.plans.find((item) => item.id === req.body.planId);
  if (!plan) return res.status(404).json({ error: 'Plan not found' });
  let customer = store.customers.find((item) => item.email === req.body.email);
  if (!customer) {
    const business = store.businesses.find((item) => item.id === plan.businessId);
    customer = { id: crypto.randomUUID(), businessId: business.id, name: req.body.name, email: req.body.email };
    store.customers.push(customer);
  }
  const subscription = { id: crypto.randomUUID(), customerId: customer.id, planId: plan.id, status: 'PENDING', startDate: null, nextRenewalDate: null, createdAt: new Date().toISOString() };
  store.subscriptions.push(subscription);
  res.status(201).json(enrichSubscription(subscription));
});
app.post('/api/subscriptions/:id/cancel', auth(), (req, res) => {
  const subscription = store.subscriptions.find((item) => item.id === req.params.id);
  if (!subscription) return res.status(404).json({ error: 'Subscription not found' });
  Object.assign(subscription, { status: 'CANCELLED', cancelledAt: new Date().toISOString(), nextRenewalDate: null });
  res.json(enrichSubscription(subscription));
});

app.get('/api/payments', auth(), (_req, res) => res.json(store.payments.map((payment) => ({ ...payment, customer: store.customers.find((item) => item.id === payment.customerId) }))));
app.post('/api/payments/demo', (req, res) => {
  const { subscriptionId, method = 'Mobile Money', outcome = 'success', idempotencyKey } = req.body;
  if (!subscriptionId) return res.status(400).json({ error: 'subscriptionId is required' });
  const key = idempotencyKey || crypto.randomUUID();
  const existing = store.payments.find((item) => item.idempotencyKey === key);
  if (existing) return res.json(existing);
  const subscription = store.subscriptions.find((item) => item.id === subscriptionId);
  if (!subscription) return res.status(404).json({ error: 'Subscription not found' });
  const plan = store.plans.find((item) => item.id === subscription.planId);
  const succeeded = outcome !== 'failed';
  const payment = { id: crypto.randomUUID(), subscriptionId, customerId: subscription.customerId, amount: plan.price, currency: plan.currency, method, status: succeeded ? 'SUCCEEDED' : 'FAILED', isDemo: true, idempotencyKey: key, createdAt: new Date().toISOString() };
  store.payments.push(payment);
  if (succeeded) {
    const renewal = new Date();
    if (plan.billingInterval === 'YEARLY') renewal.setFullYear(renewal.getFullYear() + 1);
    else if (plan.billingInterval === 'WEEKLY') renewal.setDate(renewal.getDate() + 7);
    else renewal.setMonth(renewal.getMonth() + 1);
    Object.assign(subscription, { status: 'ACTIVE', startDate: new Date().toISOString(), nextRenewalDate: renewal.toISOString() });
  }
  res.status(201).json({ payment, subscription: enrichSubscription(subscription) });
});

app.get('/api/apps', auth(['DEVELOPER']), (req, res) => res.json(store.applications.filter((item) => item.developerId === store.developers.find((dev) => dev.userId === req.user.sub)?.id).map(({ apiKey, ...item }) => item)));
app.post('/api/v1/apps', auth(['DEVELOPER']), (req, res) => {
  const developer = store.developers.find((item) => item.userId === req.user.sub);
  const apiKey = `pk_test_${crypto.randomBytes(12).toString('hex')}`;
  const appItem = { id: crypto.randomUUID(), name: req.body.name, developerId: developer.id, apiKey, sandbox: req.body.sandbox !== false, webhookUrl: req.body.webhookUrl };
  store.applications.push(appItem);
  res.status(201).json({ ...appItem, apiKey });
});

app.get('/api/v1/plans', (_req, res) => res.json(store.plans.map((plan) => ({ id: plan.id, name: plan.name, price: plan.price, currency: plan.currency, billingInterval: plan.billingInterval, status: plan.status }))));

app.get('/api/notifications', auth(), (req, res) => res.json(store.notifications.filter((item) => item.userId === req.user.sub)));
app.get('/api/exports/payments.csv', auth(['BUSINESS_OWNER']), (_req, res) => {
  const rows = [['id', 'customer', 'amount', 'currency', 'method', 'status', 'demo', 'createdAt'], ...store.payments.map((payment) => [payment.id, store.customers.find((item) => item.id === payment.customerId)?.name || '', payment.amount, payment.currency, payment.method, payment.status, payment.isDemo, payment.createdAt])];
  res.setHeader('Content-Type', 'text/csv'); res.setHeader('Content-Disposition', 'attachment; filename="paynest-payments.csv"'); res.send(rows.map((row) => row.map((value) => `"${String(value).replaceAll('"', '""')}"`).join(',')).join('\n'));
});

app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ error: 'Internal server error' }); });
app.listen(PORT, () => console.log(`PayNest API listening on http://localhost:${PORT}`));
