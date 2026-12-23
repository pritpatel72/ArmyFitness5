export type Plan = { id: string; name: string; duration: number; price: number; sortOrder?: number };
export type Member = { id: string; memberCode?:string; memberNumber?:number; planId?:string|null; name: string; phone: string; plan: string; start: string; end: string; fee: number; paid: number; discount: number; notes: string; photo?: string; whatsappConsent?: boolean; whatsappConsentAt?: string|null };
export const daysLeft = (date: string) => {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  if (!dateOnly) return Math.ceil((new Date(date).getTime() - new Date().setHours(0,0,0,0)) / 86400000);
  const [, y, m, d] = dateOnly.map(Number);
  const target = Date.UTC(y, m - 1, d);
  const today = new Date();
  const currentDay = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - currentDay) / 86400000);
};
export const money = (n: number) => `₹${Math.max(0,n).toLocaleString('en-IN')}`;
export const statusOf = (m: Member, threshold=7) => daysLeft(m.end) < 0 ? 'Expired' : daysLeft(m.end) <= threshold ? 'Expiring' : 'Active';
