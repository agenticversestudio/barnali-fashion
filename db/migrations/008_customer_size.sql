-- The size the customer usually wears (free text such as "M", "XL", "Blouse 36"), so staff do not have to ask again at every booking.
ALTER TABLE customers ADD COLUMN size TEXT;
