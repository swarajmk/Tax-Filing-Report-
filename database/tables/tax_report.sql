CREATE TABLE IF NOT EXISTS categories (
    category_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
);

INSERT OR IGNORE INTO categories (name) VALUES
    ('Rent'),
    ('Comcast'),
    ('PSEG'),
    ('Transportation'),
    ('Fuel'),
    ('Health insurance'),
    ('Meals'),
    ('NJ Gov'),
    ('Office purchase');

CREATE TABLE IF NOT EXISTS cards (
    card_id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE
);

INSERT OR IGNORE INTO cards (name) VALUES
    ('Discover'),
    ('DCU'),
    ('BOA'),
    ('Affinity'),
    ('Chase'),
    ('Business Debit'),
    ('Business Credit');

CREATE TABLE IF NOT EXISTS tax_report (
    item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
    description TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Office purchase' REFERENCES categories(name),
    amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    card_used TEXT NOT NULL DEFAULT '' REFERENCES cards(name),
    url TEXT NOT NULL DEFAULT '',
    pdf_image TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_tax_report_date ON tax_report(purchase_date);
CREATE INDEX IF NOT EXISTS idx_tax_report_category ON tax_report(category);
CREATE INDEX IF NOT EXISTS idx_tax_report_card ON tax_report(card_used);
CREATE INDEX IF NOT EXISTS idx_tax_report_amount ON tax_report(amount);
