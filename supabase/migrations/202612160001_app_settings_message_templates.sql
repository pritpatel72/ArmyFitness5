-- Add message templates expected by the mobile app's settings upsert.
alter table public.app_settings
  add column if not exists welcome_template text not null default 'Hi {name}, welcome to The Army Fitness! Your {plan} membership is active from {start_date} to {expiry_date}. We are excited to support your fitness journey. See you at the gym!';

alter table public.app_settings
  add column if not exists upgrade_template text not null default 'Hi {name}, your membership has been upgraded to {plan}! Your new membership is valid through {expiry_date}. We look forward to helping you reach your fitness goals. Thank you, The Army Fitness.';
