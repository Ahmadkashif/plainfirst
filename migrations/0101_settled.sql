-- What a person answered about ingredients that the reader doesn't know: {"group|word": {"key": "wheat" or "", "by": name, "at": time}}
alter table product add column settled text not null default '{}';
-- Words from the allergen column of a pasted list that are not an allergen we know
alter table product add column given text not null default '[]';
