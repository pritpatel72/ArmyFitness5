export type Plan = {
  id: string;
  name: string;
  duration: number;
  price: number;
};

export type Member = {
  id: string;
  memberCode?: string;
  planId?: string | null;
  name: string;
  phone: string;
  plan: string;
  start: string;
  end: string;
  fee: number;
  paid: number;
  discount: number;
  notes: string;
  photo?: string;
};

export const daysLeft = (date: string) =>
  Math.ceil((new Date(date).getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000);

export const money = (n: number) => `₹${Math.max(0, n).toLocaleString('en-IN')}`;

export const statusOf = (m: Member, threshold = 7) =>
  daysLeft(m.end) < 0 ? 'Expired' : daysLeft(m.end) <= threshold ? 'Expiring' : 'Active';
