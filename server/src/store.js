import bcrypt from 'bcryptjs';

const now = new Date();
const iso = (days) => new Date(now.getTime() + days * 86400000).toISOString();

export const store = {
  users: [],
  businesses: [],
  developers: [],
  applications: [],
  plans: [],
  customers: [],
  subscriptions: [],
  payments: [],
  notifications: [],
  apiLogs: [],
  auditLogs: []
};

export async function seedStore() {
  if (store.users.length) return;
  const password = await bcrypt.hash('Demo123!', 10);
  const businessOwner = { id: 'user-owner', name: 'Amanuel Tesfaye', email: 'owner@paynest.demo', passwordHash: password, role: 'BUSINESS_OWNER' };
  const developer = { id: 'user-dev', name: 'Sara Alem', email: 'dev@paynest.demo', passwordHash: password, role: 'DEVELOPER' };
  const customer = { id: 'user-customer', name: 'Liya Bekele', email: 'student@paynest.demo', passwordHash: password, role: 'CUSTOMER' };
  store.users.push(businessOwner, developer, customer);
  store.businesses.push({ id: 'biz-learn', name: 'Aster Learning', ownerId: businessOwner.id, currency: 'ETB' });
  store.developers.push({ id: 'dev-profile', userId: developer.id });
  store.applications.push({ id: 'app-learning', name: 'Aster Learn Mobile', developerId: 'dev-profile', apiKey: 'pk_test_demo_learning', sandbox: true, webhookUrl: 'https://example.com/webhooks/paynest' });
  store.plans.push(
    { id: 'plan-premium', businessId: 'biz-learn', name: 'Premium Learning', description: 'Unlimited courses, certificates and offline lessons', price: 500, currency: 'ETB', billingInterval: 'MONTHLY', trialDays: 7, status: 'ACTIVE' },
    { id: 'plan-starter', businessId: 'biz-learn', name: 'Starter Learning', description: 'Core course access for independent learners', price: 250, currency: 'ETB', billingInterval: 'MONTHLY', trialDays: 0, status: 'ACTIVE' },
    { id: 'plan-team', businessId: 'biz-learn', name: 'Team Yearly', description: 'Shared learning for teams and classrooms', price: 4800, currency: 'ETB', billingInterval: 'YEARLY', trialDays: 14, status: 'ACTIVE' }
  );
  store.customers.push(
    { id: 'cust-liya', businessId: 'biz-learn', userId: customer.id, name: 'Liya Bekele', email: 'student@paynest.demo' },
    { id: 'cust-dawit', businessId: 'biz-learn', name: 'Dawit Mulu', email: 'dawit@example.com' },
    { id: 'cust-mera', businessId: 'biz-learn', name: 'Mera Tadesse', email: 'mera@example.com' }
  );
  store.subscriptions.push(
    { id: 'sub-liya', customerId: 'cust-liya', planId: 'plan-premium', status: 'ACTIVE', startDate: iso(-12), nextRenewalDate: iso(18), createdAt: iso(-12) },
    { id: 'sub-dawit', customerId: 'cust-dawit', planId: 'plan-starter', status: 'PENDING', startDate: null, nextRenewalDate: null, createdAt: iso(-2) },
    { id: 'sub-mera', customerId: 'cust-mera', planId: 'plan-team', status: 'CANCELLED', startDate: iso(-80), nextRenewalDate: null, cancelledAt: iso(-5), createdAt: iso(-80) }
  );
  store.payments.push(
    { id: 'pay-1', subscriptionId: 'sub-liya', customerId: 'cust-liya', amount: 500, currency: 'ETB', method: 'Mobile Money', status: 'SUCCEEDED', isDemo: true, idempotencyKey: 'demo-pay-1', createdAt: iso(-12) },
    { id: 'pay-2', subscriptionId: 'sub-dawit', customerId: 'cust-dawit', amount: 250, currency: 'ETB', method: 'Card', status: 'FAILED', isDemo: true, idempotencyKey: 'demo-pay-2', createdAt: iso(-2) }
  );
  store.notifications.push(
    { id: 'not-1', userId: businessOwner.id, title: 'New subscription', message: 'Liya Bekele subscribed to Premium Learning', read: false, createdAt: iso(-12) },
    { id: 'not-2', userId: businessOwner.id, title: 'Upcoming renewal', message: 'Premium Learning renews in 18 days', read: false, createdAt: iso(-1) }
  );
}
