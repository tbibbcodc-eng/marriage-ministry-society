-- Development seed. Safe to run once on a fresh database.

INSERT INTO spaces (slug, name, description, kind, visible_roles, position) VALUES
  ('welcome', 'Welcome', 'Start here. Introduce yourselves and tell us where you serve.', 'feed', 'founding,early,member', 1),
  ('the-track', 'The Track', 'Ten levels from Relational Distress to Multiplier, with a together step at every level.', 'track', 'founding,early,member', 2),
  ('sessions', 'Society Sessions', 'Live classes for married couples who serve, and the replays.', 'sessions', 'founding,early,member', 3),
  ('vault', 'The Vault', 'Downloads, worksheets and the Cheat Codes.', 'vault', 'founding,early,member', 4),
  ('served-and-survived', 'Served & Survived', 'Monday wins. You served, you survived. Tell us.', 'feed', 'founding,early,member', 5),
  ('founders-room', 'Founders Room', 'Pre-launch planning for founding couples.', 'feed', 'founding', 6),
  ('early-access', 'Early Access', 'The community before it opens publicly.', 'feed', 'founding,early', 7);

INSERT INTO levels (number, name, summary, together_step) VALUES
  (1, 'Safety Audit', 'Is home a safe place for both of you to tell the truth?', 'Sit down together and each name one thing that makes you feel unsafe to speak. Listen without defending.'),
  (2, 'Unified Front', 'Do you present as one to the church, the kids and each other?', 'Plan this week''s Cheat Code date. Agree on one decision you will now make together, not alone.'),
  (3, 'Origin Audit', 'What did each of you bring into this marriage from the homes you grew up in?', 'Each of you shares one pattern from your parents'' marriage you want to keep and one you want to leave.'),
  (4, 'Spiritual Audit', 'Are you praying and reading together, or only in public?', 'Pray together out loud three times this week. Record the days here.'),
  (5, 'Agency Audit', 'Who decides what, and did you both agree to it?', 'List the five decisions that cause the most friction. Assign each one an owner, together.'),
  (6, 'Reality Audit', 'What is actually true about your schedule, money and energy right now?', 'Lay out one real week on paper, side by side. Mark where ministry takes from marriage.'),
  (7, 'Level 7', 'Edit this level in the admin panel.', 'Edit this together step in the admin panel.'),
  (8, 'Level 8', 'Edit this level in the admin panel.', 'Edit this together step in the admin panel.'),
  (9, 'Level 9', 'Edit this level in the admin panel.', 'Edit this together step in the admin panel.'),
  (10, 'Multiplier', 'Your marriage now builds other marriages.', 'Choose one couple to mentor and set your first date with them.');
