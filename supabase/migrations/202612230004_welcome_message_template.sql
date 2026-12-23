alter table public.app_settings
  alter column welcome_template
  set default 'Hi {name}! 🙌 Your gym pass is here! 🎉 You can use it to access The Army Fitness 🪖 from {start_date} to {expiry_date}.';

update public.app_settings
set welcome_template = 'Hi {name}! 🙌 Your gym pass is here! 🎉 You can use it to access The Army Fitness 🪖 from {start_date} to {expiry_date}.';
