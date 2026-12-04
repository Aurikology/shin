CREATE TABLE device_person (
        device_id TEXT NOT NULL, person TEXT NOT NULL,
        first_seen TEXT NOT NULL, last_seen TEXT NOT NULL,
        PRIMARY KEY (device_id, person));
