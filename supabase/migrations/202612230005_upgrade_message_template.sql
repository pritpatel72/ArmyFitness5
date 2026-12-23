alter table public.app_settings
  alter column upgrade_template
  set default 'Hi {name}! 🎉💪

Great news! Your gym membership has been successfully upgraded! 🚀

Your new membership plan is now active from {start_date} to {expiry_date}.

Keep challenging yourself, stay consistent, and take your fitness journey to the next level! 🔥

Thank you for being part of The Army Fitness! 🪖

Team The Army Fitness 🏋️';

update public.app_settings
set upgrade_template = 'Hi {name}! 🎉💪

Great news! Your gym membership has been successfully upgraded! 🚀

Your new membership plan is now active from {start_date} to {expiry_date}.

Keep challenging yourself, stay consistent, and take your fitness journey to the next level! 🔥

Thank you for being part of The Army Fitness! 🪖

Team The Army Fitness 🏋️';
