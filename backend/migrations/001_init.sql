-- Skema awal sesuai erd.md. Uang disimpan sebagai rupiah bulat (BIGINT).

CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  name text NOT NULL
);
INSERT INTO roles (code, name) VALUES
  ('SUPER_ADMIN', 'Super Admin'),
  ('CONTENT_ADMIN', 'Content Admin'),
  ('ORDER_ADMIN', 'Order Admin');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  display_name text NOT NULL,
  password_hash text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(id),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE sessions (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

CREATE TABLE students (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  display_name text NOT NULL,
  class_label text,
  publication_consent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_type text NOT NULL CHECK (category_type IN ('ARTWORK', 'PRODUCT', 'SERVICE')),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE artworks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES categories(id),
  student_id uuid REFERENCES students(id),
  created_by_user_id uuid NOT NULL REFERENCES users(id),
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text NOT NULL DEFAULT '',
  image_key text,
  alt_text text NOT NULL DEFAULT '',
  focal_point text NOT NULL DEFAULT '50% 50%',
  publication_status text NOT NULL DEFAULT 'DRAFT' CHECK (publication_status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX artworks_status_published_idx ON artworks (publication_status, published_at);
CREATE INDEX artworks_category_status_idx ON artworks (category_id, publication_status);

CREATE TABLE catalog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES categories(id),
  created_by_user_id uuid NOT NULL REFERENCES users(id),
  item_type text NOT NULL CHECK (item_type IN ('PRODUCT', 'SERVICE')),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  image_key text,
  alt_text text NOT NULL DEFAULT '',
  price bigint CHECK (price IS NULL OR price >= 0), -- NULL = harga belum ditetapkan, jangan tampil sebagai Rp0
  lead_time text,
  terms text,
  availability_status text NOT NULL DEFAULT 'AVAILABLE' CHECK (availability_status IN ('AVAILABLE', 'UNAVAILABLE')),
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX catalog_items_listing_idx ON catalog_items (item_type, status, availability_status, category_id);

CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code text NOT NULL UNIQUE,
  access_token_hash text NOT NULL,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  customer_phone text NOT NULL,
  shipping_address text,
  customer_note text,
  total_amount bigint NOT NULL CHECK (total_amount >= 0),
  order_status text NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (order_status IN
    ('PENDING_PAYMENT', 'WAITING_VERIFICATION', 'PAID', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_status_created_idx ON orders (order_status, created_at);

CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  catalog_item_id uuid NOT NULL REFERENCES catalog_items(id),
  item_type_snapshot text NOT NULL,
  item_name_snapshot text NOT NULL,
  unit_price_snapshot bigint NOT NULL CHECK (unit_price_snapshot >= 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  subtotal bigint NOT NULL,
  item_note text,
  CHECK (subtotal = quantity * unit_price_snapshot)
);
CREATE INDEX order_items_order_idx ON order_items (order_id);

CREATE TABLE payment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  reviewed_by_user_id uuid REFERENCES users(id),
  amount_claimed bigint NOT NULL CHECK (amount_claimed > 0),
  payment_channel text NOT NULL,
  sender_name text NOT NULL,
  transfer_date date NOT NULL,
  transfer_reference text,
  proof_file_key text NOT NULL,
  status text NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED', 'APPROVED', 'REJECTED')),
  review_note text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE INDEX payment_submissions_order_idx ON payment_submissions (order_id, status, submitted_at);
-- Satu pesanan hanya boleh punya satu bukti yang sedang menunggu verifikasi.
CREATE UNIQUE INDEX payment_submissions_one_pending ON payment_submissions (order_id) WHERE status = 'SUBMITTED';

CREATE TABLE receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id),
  payment_submission_id uuid NOT NULL UNIQUE REFERENCES payment_submissions(id),
  receipt_number text NOT NULL UNIQUE,
  issued_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES users(id),
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text,
  result text NOT NULL,
  correlation_id text NOT NULL,
  request_ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_actor_idx ON audit_logs (actor_user_id, created_at);
