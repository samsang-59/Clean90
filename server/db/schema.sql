
CREATE TABLE track (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    allows_rest BOOLEAN NOT NULL,
    description TEXT NOT NULL 
);

CREATE TABLE "user" (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email TEXT NOT NULL ,
    username TEXT ,
    password_hash TEXT NOT NULL ,
    display_name TEXT NOT NULL ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX user_email_unique ON "user" (lower(email));
CREATE UNIQUE INDEX user_display_name_unique ON "user" (lower(display_name));

CREATE TABLE ruleset (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name TEXT UNIQUE NOT NULL ,
    description TEXT ,
    num_phases SMALLINT NOT NULL CHECK (num_phases > 0) ,
    total_days SMALLINT NOT NULL CHECK (total_days > 0)  , 
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE phase_rule (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ruleset_id INT NOT NULL REFERENCES ruleset(id),
    phase_number SMALLINT NOT NULL CHECK (phase_number > 0),
    day_length SMALLINT NOT NULL CHECK (day_length > 0),
    cheat_allowance SMALLINT NOT NULL CHECK (cheat_allowance >=0),
    rest_cap SMALLINT NOT NULL CHECK (rest_cap >= 0),
    CONSTRAINT phase_number_per_ruleset UNIQUE(ruleset_id , phase_number)
);

CREATE TABLE enrollment (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL REFERENCES "user"(id),
    track_id INT NOT NULL REFERENCES track(id),
    ruleset_id INT NOT NULL REFERENCES ruleset(id),
    attempt_number SMALLINT NOT NULL,
    start_date DATE NOT NULL ,
    status TEXT NOT NULL CHECK(status IN ('active' , 'eliminated' , 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX one_active_per_user ON enrollment (user_id) 
WHERE status = 'active';

CREATE INDEX enrollment_leaderboard ON enrollment(track_id)
WHERE status = 'active';

CREATE TABLE checkin (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    enrollment_id INT NOT NULL REFERENCES enrollment(id),
    day_number SMALLINT NOT NULL CHECK( day_number > 0),
    status TEXT NOT NULL CHECK(status IN ('clean' , 'off' , 'rest')),
    source TEXT NOT NULL CHECK (source IN ('user' , 'auto')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT day_number_per_enrollment UNIQUE(enrollment_id , day_number)
);

CREATE TABLE rest_day (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    enrollment_id INT NOT NULL REFERENCES enrollment(id),
    task TEXT NOT NULL CHECK (task IN ('workout' , 'deep_work')),
    day_number SMALLINT NOT NULL CHECK (day_number > 0),
    CONSTRAINT enrollment_task_daynumber UNIQUE (enrollment_id , task , day_number)
);

CREATE TABLE all_task_detail (
    id INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY , 
    checkin_id INT NOT NULL REFERENCES checkin(id) ,
    task TEXT NOT NULL CHECK (task IN ('sugar','junk','workout','deep_work')),
    status TEXT NOT NULL CHECK (status IN ('clean','off','rest')),
    CONSTRAINT one_row_per_task_all_day UNIQUE (checkin_id , task)
);