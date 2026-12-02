-- 003_seed.sql
-- Realistic sample data for the SRCA platform (Solomon Islands).
-- Run after 002_schema.sql. Do not edit once it has been run on RDS.
--
-- Public totals this seed is built to produce (founders' snapshot on the site):
--   977 children supported with school fees
--   105 WASH stations built
--   110 local employees in SRCA-supported businesses
--    65 widows and single mothers receiving food support
--
-- How the site should count them (approved field entries only):
--   Students:   SUM(people_served) WHERE entry_type = 'school_payment'
--   Stations:   COUNT(*)           WHERE entry_type = 'installation'
--   Employees:  latest approved 'business_metrics' entry per business, SUM(employees)
--   Food:       SUM(people_served) WHERE entry_type = 'food_distribution'
-- The DO block at the bottom checks these and rolls everything back if any total is off.
--
-- Staff accounts get a placeholder password_hash ('!') that can't be used to log in.
-- Set real passwords through the app once login is built. No secrets live in this file.
-- All people, emails and businesses are fictional. Emails use example.* domains.

BEGIN;

-- =========================================================
-- Lookups
-- =========================================================

INSERT INTO pillar (pillar_name, pillar_description) VALUES
('Education', 'School-fee support that keeps children in primary and secondary school.'),
('Basic Human Needs', 'Safe water, handwashing stations, sanitation and food support for vulnerable households.'),
('Job Creation', 'Community businesses that create local paid work and build skills.');

INSERT INTO support_type (support_type_name) VALUES
('Funding'),
('Volunteering'),
('In-kind donation'),
('Technical expertise'),
('Student project');

-- =========================================================
-- Staff (Honiara office, field officers, US team)
-- =========================================================

INSERT INTO staff (role_id, first_name, last_name, email, password_hash, mfa_enabled)
SELECT r.role_id, v.first_name, v.last_name, v.email, '!', v.mfa
FROM (VALUES
  ('admin',  'Emily', 'Carter',  'emily.carter@srca.example.org',  TRUE),
  ('editor', 'Ruth',  'Aihunu',  'ruth.aihunu@srca.example.org',   TRUE),
  ('editor', 'David', 'Lund',    'david.lund@srca.example.org',    TRUE),
  ('editor', 'Mara',  'Sipolo',  'mara.sipolo@srca.example.org',   FALSE),
  ('editor', 'Joel',  'Tanito',  'joel.tanito@srca.example.org',   FALSE),
  ('editor', 'Grace', 'Lomea',   'grace.lomea@srca.example.org',   FALSE),
  ('editor', 'Peter', 'Fafale',  'peter.fafale@srca.example.org',  FALSE),
  ('editor', 'Benjamin', 'Kwaimani', 'ben.kwaimani@srca.example.org', FALSE),
  ('viewer', 'Sarah', 'Nguyen',  'sarah.nguyen@srca.example.org',  FALSE)
) AS v(role_name, first_name, last_name, email, mfa)
JOIN staff_role r ON r.role_name = v.role_name;

-- =========================================================
-- Projects
-- =========================================================

INSERT INTO project (pillar_id, project_name, province, latitude, longitude, description)
SELECT p.pillar_id, v.name, v.province, v.lat, v.lon, v.descr
FROM (VALUES
  ('Education', 'School fee support - Guadalcanal Plains', 'Guadalcanal', -9.420000, 160.210000,
   'Annual school fees for primary students in Tetere, Ruavatu, Visale, Aola and Avuavu.'),
  ('Education', 'School fee support - Malaita', 'Malaita', -8.770000, 160.700000,
   'Fees and registration for students around Auki, Malu''u, Atori and Afio.'),
  ('Education', 'School fee support - Western', 'Western', -8.100000, 156.840000,
   'Fees for students in Gizo, Munda and Noro.'),
  ('Education', 'School fee support - Makira-Ulawa', 'Makira-Ulawa', -10.450000, 161.920000,
   'Fees for students in Kirakira and the Arosi district.'),
  ('Education', 'School fee support - Isabel', 'Isabel', -8.140000, 159.590000,
   'Fees for students in Buala and Kia.'),
  ('Basic Human Needs', 'Handwashing stations - North Guadalcanal', 'Guadalcanal', -9.280000, 159.730000,
   'Concrete handwashing sinks with 1,000 L tanks at schools, clinics and meeting houses.'),
  ('Basic Human Needs', 'Handwashing stations - North Malaita', 'Malaita', -8.360000, 160.640000,
   'Handwashing stations and tank repairs for villages around Malu''u.'),
  ('Basic Human Needs', 'Village water tanks - Roviana Lagoon', 'Western', -8.330000, 157.260000,
   'Rainwater tanks and handwashing points for island villages near Munda.'),
  ('Basic Human Needs', 'Handwashing stations - Choiseul', 'Choiseul', -6.710000, 156.400000,
   'Handwashing stations for schools and churches around Taro and Choiseul Bay.'),
  ('Basic Human Needs', 'Handwashing stations - Temotu', 'Temotu', -10.730000, 165.840000,
   'Handwashing stations for communities around Lata on Nendo.'),
  ('Basic Human Needs', 'Handwashing stations - Central Islands', 'Central', -9.100000, 160.150000,
   'Handwashing stations for villages on Nggela and around Tulagi.'),
  ('Basic Human Needs', 'Food support for widows and single mothers', 'Guadalcanal', -9.430000, 159.920000,
   'Monthly food parcels for widows and single mothers in settlements on the edge of Honiara.')
) AS v(pillar, name, province, lat, lon, descr)
JOIN pillar p ON p.pillar_name = v.pillar;

-- =========================================================
-- Businesses (sustain_target_revenue is monthly, in SBD)
-- =========================================================

INSERT INTO business (business_name, description, start_date, province, latitude, longitude, sustain_target_revenue) VALUES
('Tetere Fresh Growers', 'Community garden growing slippery cabbage, eggplant and watermelon for Honiara Central Market.', '2025-04-14', 'Guadalcanal', -9.425000, 160.205000, 55000.00),
('Auki Coconut Oil Cooperative', 'Village cooperative pressing virgin coconut oil for local shops and export buyers.', '2025-03-03', 'Malaita', -8.765000, 160.705000, 45000.00),
('Gizo Seaweed Farmers', 'Family seaweed farms that dry and sell cottonii to exporters in Gizo.', '2025-07-21', 'Western', -8.095000, 156.835000, 30000.00),
('Kirakira Cocoa Fermentary', 'Shared fermentary and solar dryer that buys wet cocoa beans from smallholders.', '2025-05-12', 'Makira-Ulawa', -10.455000, 161.915000, 35000.00),
('Buala Women''s Sewing Group', 'Women''s group sewing school uniforms and meri blouses for Isabel schools and markets.', '2025-09-01', 'Isabel', -8.145000, 159.595000, 20000.00),
('Munda Eco-Lodge Kitchen', 'Catering kitchen supplying meals to guesthouses and dive operators in Munda.', '2025-08-04', 'Western', -8.325000, 157.255000, 34000.00),
('Lata Solar Charging Kiosk', 'Solar phone and lamp charging kiosk with a small mobile top-up counter.', '2026-02-02', 'Temotu', -10.725000, 165.845000, 9000.00),
('Malu''u Fish Market Co-op', 'Fishers'' co-op with an ice chest and weekly market stall in Malu''u.', '2025-06-16', 'Malaita', -8.355000, 160.645000, 36000.00),
('White River Bakery', 'Small bakery selling bread and buns to settlements in west Honiara.', '2025-10-06', 'Guadalcanal', -9.435000, 159.915000, 30000.00);

-- =========================================================
-- Field entries: school fees (977 students)
-- =========================================================

INSERT INTO field_entry (client_uuid, pillar_id, project_id, entry_type, entry_date, latitude, longitude,
                         people_served, note, recorded_by, review_status, reviewed_by, reviewed_at)
SELECT gen_random_uuid(), pr.pillar_id, pr.project_id, 'school_payment', v.d::date,
       pr.latitude + v.dlat, pr.longitude + v.dlon, v.n, v.note,
       (SELECT staff_id FROM staff WHERE email = v.officer), 'approved',
       (SELECT staff_id FROM staff WHERE email = 'ruth.aihunu@srca.example.org'), v.d::date + 3
FROM (VALUES
  ('School fee support - Guadalcanal Plains', '2026-02-09',  0.000,  0.000, 64, 'Tetere primary: annual fees paid for 64 students, SBD 600 each. Receipts checked.', 'mara.sipolo@srca.example.org'),
  ('School fee support - Guadalcanal Plains', '2026-02-10',  0.020,  0.060, 58, 'Ruavatu area primary: fees for 58 students, SBD 600 each.', 'mara.sipolo@srca.example.org'),
  ('School fee support - Guadalcanal Plains', '2026-02-12',  0.140, -0.480, 71, 'Visale area primary: fees for 71 students, SBD 600 each.', 'mara.sipolo@srca.example.org'),
  ('School fee support - Guadalcanal Plains', '2026-02-16', -0.110,  0.270, 49, 'Aola area primary: fees for 49 students, SBD 600 each.', 'mara.sipolo@srca.example.org'),
  ('School fee support - Guadalcanal Plains', '2026-02-19', -0.380,  0.150, 70, 'Avuavu area primary: fees for 70 students on the Weathercoast, SBD 600 each.', 'mara.sipolo@srca.example.org'),
  ('School fee support - Malaita',            '2026-02-11',  0.000,  0.000, 82, 'Auki secondary: fees for 82 students, SBD 1,200 each.', 'joel.tanito@srca.example.org'),
  ('School fee support - Malaita',            '2026-02-13',  0.410, -0.060, 61, 'Malu''u area primary: fees for 61 students, SBD 600 each.', 'joel.tanito@srca.example.org'),
  ('School fee support - Malaita',            '2026-02-18',  0.180,  0.150, 47, 'Atori area primary: fees for 47 students, SBD 600 each.', 'joel.tanito@srca.example.org'),
  ('School fee support - Malaita',            '2026-02-20', -0.170,  0.200, 78, 'Afio area primary: fees for 78 students in South Malaita, SBD 600 each.', 'joel.tanito@srca.example.org'),
  ('School fee support - Western',            '2026-02-10',  0.000,  0.000, 55, 'Gizo primary: fees for 55 students, SBD 600 each.', 'grace.lomea@srca.example.org'),
  ('School fee support - Western',            '2026-02-12', -0.230,  0.420, 63, 'Munda area primary: fees for 63 students, SBD 600 each.', 'grace.lomea@srca.example.org'),
  ('School fee support - Western',            '2026-02-17', -0.130,  0.400, 53, 'Noro secondary: fees for 53 students, SBD 1,200 each.', 'grace.lomea@srca.example.org'),
  ('School fee support - Makira-Ulawa',       '2026-02-16',  0.000,  0.000, 68, 'Kirakira primary: fees for 68 students, SBD 600 each.', 'peter.fafale@srca.example.org'),
  ('School fee support - Makira-Ulawa',       '2026-02-23',  0.150, -0.150, 56, 'Arosi district primary: fees for 56 students, SBD 600 each.', 'peter.fafale@srca.example.org'),
  ('School fee support - Isabel',             '2026-02-24',  0.000,  0.000, 59, 'Buala secondary: fees for 59 students, SBD 1,200 each.', 'peter.fafale@srca.example.org'),
  ('School fee support - Isabel',             '2026-02-26',  0.470, -0.700, 43, 'Kia area primary: fees for 43 students, SBD 600 each.', 'peter.fafale@srca.example.org')
) AS v(project, d, dlat, dlon, n, note, officer)
JOIN project pr ON pr.project_name = v.project;

-- =========================================================
-- Field entries: WASH station installations (105 stations)
-- =========================================================

INSERT INTO field_entry (client_uuid, pillar_id, project_id, entry_type, entry_date, latitude, longitude,
                         people_served, note, recorded_by, review_status, reviewed_by, reviewed_at)
SELECT gen_random_uuid(), pr.pillar_id, pr.project_id, 'installation',
       DATE '2025-05-05' + ((g * 37 + v.offset_days) % 560),
       ROUND((pr.latitude  + ((g * 13) % 21 - 10) * 0.004)::numeric, 6),
       ROUND((pr.longitude + ((g * 17) % 21 - 10) * 0.004)::numeric, 6),
       30 + (g * 11) % 70,
       (ARRAY[
         'New concrete handwashing sink with 1,000 L tank at the community meeting house.',
         'Handwashing station installed at the primary school, two taps.',
         'Station installed beside the church. Village committee trained on cleaning.',
         'New tank and sink at the aid post. Gutter repaired to feed the tank.',
         'Handwashing station installed near the market shelter.'
       ])[1 + g % 5],
       (SELECT staff_id FROM staff WHERE email = v.officer), 'approved',
       (SELECT staff_id FROM staff WHERE email = 'ruth.aihunu@srca.example.org'),
       DATE '2025-05-05' + ((g * 37 + v.offset_days) % 560) + 4
FROM (VALUES
  ('Handwashing stations - North Guadalcanal', 28, 0,  'mara.sipolo@srca.example.org'),
  ('Handwashing stations - North Malaita',     26, 5,  'joel.tanito@srca.example.org'),
  ('Village water tanks - Roviana Lagoon',     18, 11, 'grace.lomea@srca.example.org'),
  ('Handwashing stations - Choiseul',          12, 17, 'ben.kwaimani@srca.example.org'),
  ('Handwashing stations - Temotu',             9, 23, 'ben.kwaimani@srca.example.org'),
  ('Handwashing stations - Central Islands',   12, 29, 'ben.kwaimani@srca.example.org')
) AS v(project, cnt, offset_days, officer)
JOIN project pr ON pr.project_name = v.project
CROSS JOIN LATERAL generate_series(1, v.cnt) AS g;

-- Follow-up visits to existing stations (not counted as new stations)
INSERT INTO field_entry (client_uuid, pillar_id, project_id, entry_type, entry_date, latitude, longitude,
                         people_served, note, recorded_by, review_status, reviewed_by, reviewed_at)
SELECT gen_random_uuid(), pr.pillar_id, pr.project_id, 'visit', v.d::date,
       pr.latitude, pr.longitude, NULL, v.note,
       (SELECT staff_id FROM staff WHERE email = v.officer), 'approved',
       (SELECT staff_id FROM staff WHERE email = 'ruth.aihunu@srca.example.org'), v.d::date + 2
FROM (VALUES
  ('Handwashing stations - North Guadalcanal', '2026-10-14', 'Follow-up visit: all taps working, soap stocked by the committee.', 'mara.sipolo@srca.example.org'),
  ('Handwashing stations - North Malaita',     '2026-10-21', 'Follow-up visit: left tap leaking. Washer replacement assigned to the village committee.', 'joel.tanito@srca.example.org'),
  ('Village water tanks - Roviana Lagoon',     '2026-11-04', 'Follow-up visit: tank cleaned and lid refitted after heavy rain.', 'grace.lomea@srca.example.org'),
  ('Handwashing stations - Choiseul',          '2026-11-12', 'Follow-up visit: station working, school using it before lunch every day.', 'ben.kwaimani@srca.example.org')
) AS v(project, d, note, officer)
JOIN project pr ON pr.project_name = v.project;

-- =========================================================
-- Field entries: food support (65 recipients)
-- =========================================================

INSERT INTO field_entry (client_uuid, pillar_id, project_id, entry_type, entry_date, latitude, longitude,
                         people_served, note, recorded_by, review_status, reviewed_by, reviewed_at)
SELECT gen_random_uuid(), pr.pillar_id, pr.project_id, 'food_distribution', v.d::date,
       pr.latitude + v.dlat, pr.longitude + v.dlon, v.n, v.note,
       (SELECT staff_id FROM staff WHERE email = 'mara.sipolo@srca.example.org'), 'approved',
       (SELECT staff_id FROM staff WHERE email = 'ruth.aihunu@srca.example.org'), v.d::date + 1
FROM (VALUES
  ('2026-11-06',  0.000,  0.000, 18, 'White River: rice, tinned fish, cooking oil and soap for 18 women.'),
  ('2026-11-07',  0.010,  0.080, 15, 'Kukum Highway settlements: parcels for 15 women.'),
  ('2026-11-13', -0.010, -0.050, 20, 'Kakabona: parcels for 20 women, delivered with the church women''s group.'),
  ('2026-11-14',  0.000,  0.230, 12, 'Henderson: parcels for 12 women.')
) AS v(d, dlat, dlon, n, note)
JOIN project pr ON pr.project_name = 'Food support for widows and single mothers';

-- =========================================================
-- Field entries: business metrics (latest month = 110 employees)
-- =========================================================

INSERT INTO field_entry (client_uuid, pillar_id, business_id, entry_type, entry_date, latitude, longitude,
                         employees, hours_worked, monthly_revenue, note, recorded_by, review_status, reviewed_by, reviewed_at)
SELECT gen_random_uuid(),
       (SELECT pillar_id FROM pillar WHERE pillar_name = 'Job Creation'),
       b.business_id, 'business_metrics', v.d::date, b.latitude, b.longitude,
       v.emp, v.emp * 148, v.rev, 'Monthly figures from the business record book (SBD).',
       (SELECT staff_id FROM staff WHERE email = v.officer), 'approved',
       (SELECT staff_id FROM staff WHERE email = 'ruth.aihunu@srca.example.org'), v.d::date + 5
FROM (VALUES
  ('Tetere Fresh Growers',         '2026-09-30', 16, 41200.00, 'mara.sipolo@srca.example.org'),
  ('Tetere Fresh Growers',         '2026-10-31', 17, 44800.00, 'mara.sipolo@srca.example.org'),
  ('Tetere Fresh Growers',         '2026-11-30', 18, 47500.00, 'mara.sipolo@srca.example.org'),
  ('Auki Coconut Oil Cooperative', '2026-09-30', 15, 36500.00, 'joel.tanito@srca.example.org'),
  ('Auki Coconut Oil Cooperative', '2026-10-31', 15, 38900.00, 'joel.tanito@srca.example.org'),
  ('Auki Coconut Oil Cooperative', '2026-11-30', 16, 40200.00, 'joel.tanito@srca.example.org'),
  ('Gizo Seaweed Farmers',         '2026-09-30', 12, 22800.00, 'grace.lomea@srca.example.org'),
  ('Gizo Seaweed Farmers',         '2026-10-31', 14, 25100.00, 'grace.lomea@srca.example.org'),
  ('Gizo Seaweed Farmers',         '2026-11-30', 14, 26300.00, 'grace.lomea@srca.example.org'),
  ('Kirakira Cocoa Fermentary',    '2026-09-30', 12, 31000.00, 'peter.fafale@srca.example.org'),
  ('Kirakira Cocoa Fermentary',    '2026-10-31', 12, 29400.00, 'peter.fafale@srca.example.org'),
  ('Kirakira Cocoa Fermentary',    '2026-11-30', 12, 33750.00, 'peter.fafale@srca.example.org'),
  ('Buala Women''s Sewing Group',  '2026-09-30',  8, 14200.00, 'peter.fafale@srca.example.org'),
  ('Buala Women''s Sewing Group',  '2026-10-31',  9, 16900.00, 'peter.fafale@srca.example.org'),
  ('Buala Women''s Sewing Group',  '2026-11-30',  9, 18450.00, 'peter.fafale@srca.example.org'),
  ('Munda Eco-Lodge Kitchen',      '2026-09-30', 10, 27600.00, 'grace.lomea@srca.example.org'),
  ('Munda Eco-Lodge Kitchen',      '2026-10-31', 11, 30250.00, 'grace.lomea@srca.example.org'),
  ('Munda Eco-Lodge Kitchen',      '2026-11-30', 11, 32100.00, 'grace.lomea@srca.example.org'),
  ('Lata Solar Charging Kiosk',    '2026-09-30',  4,  6850.00, 'ben.kwaimani@srca.example.org'),
  ('Lata Solar Charging Kiosk',    '2026-10-31',  5,  7300.00, 'ben.kwaimani@srca.example.org'),
  ('Lata Solar Charging Kiosk',    '2026-11-30',  5,  7900.00, 'ben.kwaimani@srca.example.org'),
  ('Malu''u Fish Market Co-op',    '2026-09-30', 12, 29400.00, 'joel.tanito@srca.example.org'),
  ('Malu''u Fish Market Co-op',    '2026-10-31', 13, 31800.00, 'joel.tanito@srca.example.org'),
  ('Malu''u Fish Market Co-op',    '2026-11-30', 13, 30950.00, 'joel.tanito@srca.example.org'),
  ('White River Bakery',           '2026-09-30', 11, 24600.00, 'mara.sipolo@srca.example.org'),
  ('White River Bakery',           '2026-10-31', 12, 26100.00, 'mara.sipolo@srca.example.org'),
  ('White River Bakery',           '2026-11-30', 12, 27850.00, 'mara.sipolo@srca.example.org')
) AS v(business, d, emp, rev, officer)
JOIN business b ON b.business_name = v.business;

-- =========================================================
-- Field entries waiting in the review queue (NOT counted in public totals)
-- =========================================================

INSERT INTO field_entry (client_uuid, pillar_id, project_id, entry_type, entry_date, latitude, longitude,
                         people_served, note, recorded_by, review_status, reviewed_by, reviewed_at)
SELECT gen_random_uuid(), pr.pillar_id, pr.project_id, v.etype, v.d::date,
       pr.latitude, pr.longitude, v.n, v.note,
       (SELECT staff_id FROM staff WHERE email = v.officer), v.status,
       CASE WHEN v.status = 'rejected' THEN (SELECT staff_id FROM staff WHERE email = 'ruth.aihunu@srca.example.org') END,
       CASE WHEN v.status = 'rejected' THEN v.d::date + 2 END
FROM (VALUES
  ('School fee support - Malaita',             'school_payment', '2026-11-27', 22, 'Auki secondary: Term 3 registration for 22 students. Receipt photo attached.', 'joel.tanito@srca.example.org', 'pending'),
  ('School fee support - Western',             'school_payment', '2026-11-28', 9,  'Gizo primary: receipt amount hard to read, please check photo.', 'grace.lomea@srca.example.org', 'pending'),
  ('Handwashing stations - Temotu',            'installation',   '2026-11-25', 45, 'New station at the Lata aid post.', 'ben.kwaimani@srca.example.org', 'pending'),
  ('Handwashing stations - North Guadalcanal', 'installation',   '2026-11-10', 40, 'Duplicate of an earlier installation (same station, second officer).', 'mara.sipolo@srca.example.org', 'rejected')
) AS v(project, etype, d, n, note, officer, status)
JOIN project pr ON pr.project_name = v.project;

-- =========================================================
-- CRM: contacts, inquiries, notes
-- Dates are relative to when this runs so the 5-business-day flag has live examples.
-- =========================================================

INSERT INTO contact (email, first_name, last_name, phone, org_name, org_role, country, state, newsletter_opt_in, created_at) VALUES
('anna.reed@example.org',        'Anna',    'Reed',      '+1 801 555 0142', 'Wasatch Community Foundation', 'Program Officer',     'United States', 'Utah',        TRUE,  NOW() - INTERVAL '12 days'),
('mhale@example.edu',            'Michael', 'Hale',      '+1 801 555 0187', 'Brigham Young University',     'Faculty, Information Systems', 'United States', 'Utah', FALSE, NOW() - INTERVAL '9 days'),
('jpalmer@example.com',          'Jessica', 'Palmer',    NULL,              NULL,                            NULL,                  'United States', 'Idaho',       TRUE,  NOW() - INTERVAL '8 days'),
('tsiau@example.org',            'Timothy', 'Siau',      '+677 7491 220',   'Honiara Rotary Club',           'Service Projects Chair', 'Solomon Islands', NULL,       FALSE, NOW() - INTERVAL '7 days'),
('lwong@example.com',            'Linda',   'Wong',      '+1 415 555 0119', 'Pacific Ridge Hardware',        'Owner',               'United States', 'California',  FALSE, NOW() - INTERVAL '6 days'),
('cbennett@example.org',         'Chris',   'Bennett',   NULL,              NULL,                            NULL,                  'United States', 'Arizona',     TRUE,  NOW() - INTERVAL '4 days'),
('kfonua@example.edu',           'Kalani',  'Fonua',     '+1 808 555 0163', 'BYU-Hawaii',                    'Student',             'United States', 'Hawaii',      TRUE,  NOW() - INTERVAL '2 days'),
('rgarcia@example.com',          'Rosa',    'Garcia',    '+1 702 555 0134', 'Desert Bloom Dental',           'Practice Manager',    'United States', 'Nevada',      FALSE, NOW() - INTERVAL '1 day'),
('dmorris@example.org',          'Daniel',  'Morris',    '+61 2 5550 1290', 'Coral Sea Water Trust',         'Grants Manager',      'Australia',     'New South Wales', FALSE, NOW() - INTERVAL '30 days'),
('hpeterson@example.com',        'Hannah',  'Peterson',  '+1 385 555 0175', NULL,                            NULL,                  'United States', 'Utah',        TRUE,  NOW() - INTERVAL '21 days'),
('ojensen@example.com',          'Owen',    'Jensen',    '+1 208 555 0198', 'Jensen Family Giving Fund',     'Trustee',             'United States', 'Idaho',       FALSE, NOW() - INTERVAL '45 days'),
('promo@example.net',            'Kevin',   'Marsh',     NULL,              'TopRank SEO',                   NULL,                  'United States', NULL,          FALSE, NOW() - INTERVAL '3 days');

INSERT INTO additional_contact (contact_id, first_name, last_name, email, phone, role_title)
SELECT c.contact_id, v.fn, v.ln, v.email, v.phone, v.role
FROM (VALUES
  ('anna.reed@example.org', 'Marcus', 'Ellison', 'mellison@example.org', '+1 801 555 0150', 'Director of Grants'),
  ('dmorris@example.org',   'Priya',  'Raman',   'praman@example.org',   NULL,              'Finance Officer')
) AS v(contact_email, fn, ln, email, phone, role)
JOIN contact c ON c.email = v.contact_email;

INSERT INTO inquiry (contact_id, owner_staff_id, inquiry_type, giving_range, university, program, message,
                     consent_to_contact, source_page, status, is_spam, submitted_at, first_response_at)
SELECT c.contact_id,
       (SELECT staff_id FROM staff WHERE email = v.owner_email),
       v.itype, v.giving, v.uni, v.prog, v.msg, TRUE, v.src, v.status, v.spam,
       NOW() - v.age, CASE WHEN v.resp_after IS NULL THEN NULL ELSE NOW() - v.age + v.resp_after END
FROM (VALUES
  -- Flag examples: new, no response, older than 5 business days
  ('anna.reed@example.org',  NULL::text, 'Institutional funder', '$25,000+',       NULL, NULL,
   'Our foundation funds girls'' education in the Pacific. Could we see how you verify school-fee payments and report outcomes?',
   '/education', 'new', FALSE, INTERVAL '12 days', NULL::interval),
  ('mhale@example.edu',      NULL::text, 'University',           NULL,             'Brigham Young University', 'Information Systems',
   'I teach a capstone course and would like a student team to build a maintenance tracker for your water stations next semester.',
   '/partner/board', 'new', FALSE, INTERVAL '9 days', NULL),
  ('jpalmer@example.com',    'ruth.aihunu@srca.example.org', 'Donor', '$500 - $5,000', NULL, NULL,
   'I''d like to sponsor a few students for a full year. How much does that cost and can I get updates?',
   '/inquiry/Donor', 'new', FALSE, INTERVAL '8 days', NULL),
  -- New and still inside 5 business days
  ('kfonua@example.edu',     NULL, 'Volunteer / mentor', NULL, 'BYU-Hawaii', 'Business Management',
   'I grew up in Honiara and am studying business. I could mentor one of the community businesses remotely.',
   '/partner', 'new', FALSE, INTERVAL '2 days', NULL),
  ('rgarcia@example.com',    NULL, 'Business', '$5,000 - $25,000', NULL, NULL,
   'Our dental practice wants to fund handwashing stations at schools. Is there a per-station cost?',
   '/water', 'new', FALSE, INTERVAL '1 day', NULL),
  -- In progress, already responded to
  ('tsiau@example.org',      'ruth.aihunu@srca.example.org', 'Business', NULL, NULL, NULL,
   'Our club has volunteers and a truck in Honiara. We can help deliver tanks to North Guadalcanal sites.',
   '/water', 'in_progress', FALSE, INTERVAL '7 days', INTERVAL '1 day'),
  ('lwong@example.com',      'david.lund@srca.example.org', 'Business', '$500 - $5,000', NULL, NULL,
   'We can donate PVC pipe, taps and fittings for the next round of stations. Who should we ship to?',
   '/partner', 'in_progress', FALSE, INTERVAL '6 days', INTERVAL '2 days'),
  ('cbennett@example.org',   'emily.carter@srca.example.org', 'Donor', 'Under $500', NULL, NULL,
   'Is my monthly gift tax-deductible in the US?',
   '/inquiry/Donor', 'responded', FALSE, INTERVAL '4 days', INTERVAL '3 hours'),
  -- Older, resolved
  ('dmorris@example.org',    'emily.carter@srca.example.org', 'Institutional funder', '$25,000+', NULL, NULL,
   'We fund rural WASH in Melanesia and would like to discuss a two-year grant for Malaita and Temotu.',
   '/water', 'in_progress', FALSE, INTERVAL '30 days', INTERVAL '2 days'),
  ('hpeterson@example.com',  'david.lund@srca.example.org', 'Donor', '$500 - $5,000', NULL, NULL,
   'Can I give in honor of my grandmother who served a mission in the Solomon Islands?',
   '/inquiry/Donor', 'closed', FALSE, INTERVAL '21 days', INTERVAL '1 day'),
  ('ojensen@example.com',    'emily.carter@srca.example.org', 'Donor', '$5,000 - $25,000', NULL, NULL,
   'Our family fund gives once a year in December. Please send your latest impact report.',
   '/impact', 'responded', FALSE, INTERVAL '45 days', INTERVAL '2 days'),
  -- Spam
  ('promo@example.net',      NULL, 'Other', NULL, NULL, NULL,
   'Get your nonprofit to page one of Google in 30 days! Reply for a free audit.',
   '/contact', 'closed', TRUE, INTERVAL '3 days', NULL)
) AS v(contact_email, owner_email, itype, giving, uni, prog, msg, src, status, spam, age, resp_after)
JOIN contact c ON c.email = v.contact_email;

INSERT INTO inquiry_support (inquiry_id, support_type_id)
SELECT i.inquiry_id, st.support_type_id
FROM (VALUES
  ('anna.reed@example.org', 'Funding'),
  ('mhale@example.edu',     'Student project'),
  ('mhale@example.edu',     'Technical expertise'),
  ('jpalmer@example.com',   'Funding'),
  ('kfonua@example.edu',    'Volunteering'),
  ('rgarcia@example.com',   'Funding'),
  ('tsiau@example.org',     'Volunteering'),
  ('lwong@example.com',     'In-kind donation'),
  ('cbennett@example.org',  'Funding'),
  ('dmorris@example.org',   'Funding'),
  ('hpeterson@example.com', 'Funding'),
  ('ojensen@example.com',   'Funding')
) AS v(contact_email, support)
JOIN contact c ON c.email = v.contact_email
JOIN inquiry i ON i.contact_id = c.contact_id
JOIN support_type st ON st.support_type_name = v.support;

INSERT INTO inquiry_pillar (inquiry_id, pillar_id)
SELECT i.inquiry_id, p.pillar_id
FROM (VALUES
  ('anna.reed@example.org', 'Education'),
  ('mhale@example.edu',     'Basic Human Needs'),
  ('jpalmer@example.com',   'Education'),
  ('kfonua@example.edu',    'Job Creation'),
  ('rgarcia@example.com',   'Basic Human Needs'),
  ('tsiau@example.org',     'Basic Human Needs'),
  ('lwong@example.com',     'Basic Human Needs'),
  ('dmorris@example.org',   'Basic Human Needs'),
  ('hpeterson@example.com', 'Education'),
  ('ojensen@example.com',   'Education'),
  ('ojensen@example.com',   'Job Creation')
) AS v(contact_email, pillar)
JOIN contact c ON c.email = v.contact_email
JOIN inquiry i ON i.contact_id = c.contact_id
JOIN pillar p ON p.pillar_name = v.pillar;

INSERT INTO contact_note (contact_id, staff_id, note_text, created_at)
SELECT c.contact_id, s.staff_id, v.note, NOW() - v.age
FROM (VALUES
  ('tsiau@example.org',     'ruth.aihunu@srca.example.org', 'Called Timothy. Club truck available Saturdays. Sent the North Guadalcanal site list.', INTERVAL '6 days'),
  ('tsiau@example.org',     'mara.sipolo@srca.example.org', 'Met the club at the Kukum office. First delivery planned for the Visale sites.', INTERVAL '2 days'),
  ('lwong@example.com',     'david.lund@srca.example.org',  'Emailed shipping details for the Honiara office. Waiting on her parts list.', INTERVAL '4 days'),
  ('cbennett@example.org',  'emily.carter@srca.example.org','Replied with the receipt policy. Closed out once he confirms.', INTERVAL '4 days'),
  ('dmorris@example.org',   'emily.carter@srca.example.org','Intro call held. They want 2025-26 installation data by province before a full proposal.', INTERVAL '27 days'),
  ('dmorris@example.org',   'emily.carter@srca.example.org','Sent province summary and three station photos with consent on file.', INTERVAL '10 days'),
  ('ojensen@example.com',   'emily.carter@srca.example.org','Sent the November impact report. Follow up mid-December.', INTERVAL '43 days')
) AS v(contact_email, staff_email, note, age)
JOIN contact c ON c.email = v.contact_email
JOIN staff s ON s.email = v.staff_email;

-- =========================================================
-- Check the public totals. Any mismatch raises an error and rolls back the whole seed.
-- =========================================================

DO $$
DECLARE
  v_students  INT;
  v_stations  INT;
  v_employees INT;
  v_food      INT;
BEGIN
  SELECT COALESCE(SUM(people_served), 0) INTO v_students
  FROM field_entry WHERE review_status = 'approved' AND entry_type = 'school_payment';

  SELECT COUNT(*) INTO v_stations
  FROM field_entry WHERE review_status = 'approved' AND entry_type = 'installation';

  SELECT COALESCE(SUM(employees), 0) INTO v_employees
  FROM (
    SELECT DISTINCT ON (business_id) employees
    FROM field_entry
    WHERE review_status = 'approved' AND entry_type = 'business_metrics'
    ORDER BY business_id, entry_date DESC
  ) latest;

  SELECT COALESCE(SUM(people_served), 0) INTO v_food
  FROM field_entry WHERE review_status = 'approved' AND entry_type = 'food_distribution';

  IF v_students <> 977 OR v_stations <> 105 OR v_employees <> 110 OR v_food <> 65 THEN
    RAISE EXCEPTION 'Seed totals off: students %, stations %, employees %, food %',
      v_students, v_stations, v_employees, v_food;
  END IF;
END $$;

COMMIT;
