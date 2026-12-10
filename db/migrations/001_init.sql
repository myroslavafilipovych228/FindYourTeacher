CREATE TABLE roles (
  id SERIAL PRIMARY KEY,
  name VARCHAR(20) NOT NULL UNIQUE,
  inherits TEXT[] NOT NULL DEFAULT '{}',
  permissions TEXT[] NOT NULL DEFAULT '{}'
);

CREATE TABLE ldap_group_roles (
  group_cn VARCHAR(100) PRIMARY KEY,
  role_id INT NOT NULL REFERENCES roles(id)
);

CREATE TABLE departments (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL UNIQUE,
  head_name VARCHAR(200)
);

CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  ldap_uid VARCHAR(100) NOT NULL UNIQUE,
  full_name VARCHAR(200) NOT NULL,
  email VARCHAR(200) NOT NULL,
  role_id INT NOT NULL REFERENCES roles(id),
  department_id INT REFERENCES departments(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE teacher_profiles (
  user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  academic_title VARCHAR(50),
  interests TEXT,
  max_students INT NOT NULL DEFAULT 5 CHECK (max_students >= 0)
);

CREATE TABLE topics (
  id SERIAL PRIMARY KEY,
  title VARCHAR(300) NOT NULL,
  description TEXT,
  teacher_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TYPE request_status AS ENUM ('SUBMITTED', 'ACCEPTED', 'REJECTED', 'CONFIRMED');

CREATE TABLE requests (
  id SERIAL PRIMARY KEY,
  student_id INT NOT NULL REFERENCES users(id),
  teacher_id INT NOT NULL REFERENCES users(id),
  topic_id INT REFERENCES topics(id),
  message TEXT,
  status request_status NOT NULL DEFAULT 'SUBMITTED',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_users_role ON users(role_id);
CREATE INDEX idx_topics_teacher ON topics(teacher_id);
CREATE INDEX idx_requests_teacher ON requests(teacher_id);
CREATE INDEX idx_requests_student ON requests(student_id);