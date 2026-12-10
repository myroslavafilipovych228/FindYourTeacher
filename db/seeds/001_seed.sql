INSERT INTO roles (name, inherits, permissions) VALUES
  ('GUEST', '{}', '{catalog:read}'),
  ('STUDENT', '{GUEST}', '{teachers:read_details, requests:read_own, requests:create, requests:cancel_own}'),
  ('TEACHER', '{GUEST}', '{teachers:read_details, requests:read_own, profile:update_own, topics:manage_own, requests:decide}'),
  ('ADMIN', '{GUEST}', '{teachers:read_details, requests:read_own, requests:read_all, requests:confirm, assignments:manage, reports:read, users:manage, departments:manage}')
ON CONFLICT (name) DO UPDATE
  SET inherits = EXCLUDED.inherits, permissions = EXCLUDED.permissions;

INSERT INTO ldap_group_roles (group_cn, role_id) VALUES
  ('deanery', (SELECT id FROM roles WHERE name = 'ADMIN')),
  ('teachers', (SELECT id FROM roles WHERE name = 'TEACHER')),
  ('students', (SELECT id FROM roles WHERE name = 'STUDENT'))
ON CONFLICT (group_cn) DO NOTHING;

INSERT INTO departments (title, head_name) VALUES
  ('Кафедра системного проєктування', 'проф. Сковорода Г. С.'),
  ('Кафедра оптоелектронної інформатики', 'проф. Шевченко Т. Г.')
ON CONFLICT (title) DO NOTHING;

INSERT INTO users (ldap_uid, full_name, email, role_id, department_id) VALUES
  ('teach01', 'Франко Іван', 'teach01@lnu.edu.ua', (SELECT id FROM roles WHERE name = 'TEACHER'),
    (SELECT id FROM departments WHERE title = 'Кафедра системного проєктування')),
  ('teach02', 'Косач Лариса', 'teach02@lnu.edu.ua', (SELECT id FROM roles WHERE name = 'TEACHER'),
    (SELECT id FROM departments WHERE title = 'Кафедра оптоелектронної інформатики'))
ON CONFLICT (ldap_uid) DO NOTHING;

INSERT INTO teacher_profiles (user_id, academic_title, interests, max_students) VALUES
  ((SELECT id FROM users WHERE ldap_uid = 'teach01'), 'доц.', 'Розробка веб-застосунків, захист даних', 5),
  ((SELECT id FROM users WHERE ldap_uid = 'teach02'), 'асист.', 'Оптоелектроніка, обробка зображень', 4)
ON CONFLICT (user_id) DO NOTHING;

INSERT INTO topics (title, description, teacher_id)
SELECT t.title, t.description, u.id
FROM (VALUES
  ('teach01', 'Розробка серверного застосунку з RBAC', 'Express, JWT, LDAP'),
  ('teach01', 'Захист REST API від типових атак', 'OWASP Top 10'),
  ('teach02', 'Розпізнавання зображень на мікроконтролері', 'TinyML')
) AS t(uid, title, description)
JOIN users u ON u.ldap_uid = t.uid
WHERE NOT EXISTS (SELECT 1 FROM topics x WHERE x.title = t.title);