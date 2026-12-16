CREATE TABLE tax_report (
    item_id INTEGER PRIMARY KEY AUTOINCREMENT,
    purchase_date DATE DEFAULT CURRENT_DATE,
	description TEXT NOT NULL,
	amount DECIMAL(10,2) NOT NULL,
	category TEXT DEFAULT NULL,
	card_used TEXT DEFAULT NULL,
);