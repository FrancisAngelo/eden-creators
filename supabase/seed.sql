-- Eden Creators: starter data. Run after schema.sql (SQL Editor > New query > paste > Run).
-- Brands can be edited later in the admin page. Only the four launch brands start as active.

insert into public.brands (slug, name, tagline, url, color, active, sort) values
  ('onnit',      'Onnit',      'Your AI assistant on WhatsApp and Telegram',            'https://onnit.ai/',             '#E5620F', true,  10),
  ('apex-human', 'Apex Human', 'Practical AI training for people and teams',             'https://www.apexhuman.ai/',     '#2F5BEA', true,  20),
  ('maker',      'Maker',      'One request, one finished deliverable',                  'https://www.makeragent.ai/',    '#111827', true,  30),
  ('internly',   'Internly',   'Find your first internship',                             'https://internly.io/',          '#7C3AED', true,  40),
  ('citizenai',  'CitizenAI',  'Email, phone, socials, and a wallet for your AI agents', 'https://citizenagent.ai/',      '#0F766E', false, 50),
  ('chika',      'Chika',      'AI characters that remember you',                        'https://www.chikachat.com/',    '#DB2777', false, 60),
  ('movara',     'Movara',     'Interactive stories where you choose the path',          'https://www.movara.world/',     '#B45309', false, 70),
  ('paldo',      'Paldo',      'Scan receipts, earn points, win prizes',                 'https://www.paldo.to/',         '#16A34A', false, 80),
  ('sidequest',  'SideQuest',  'Paid campus campaigns for student orgs',                 'https://www.sidequest.ph/',     '#EA580C', false, 90),
  ('xentry',     'Xentry',     'Ask your business data in plain words',                  'https://www.xentry.online/',    '#0EA5E9', false, 100)
on conflict (slug) do nothing;
