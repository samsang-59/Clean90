-- ruleset seed

INSERT INTO ruleset (name , description , num_phases , total_days)
VALUES ('standard_90', 'The standard 90-day challenge: 9 phases of 10 days.', 9, 90)
ON CONFLICT(name) DO NOTHING ;

-- phase_rule
INSERT INTO phase_rule (ruleset_id , phase_number , day_length , cheat_allowance , rest_cap)
VALUES ((SELECT id FROM ruleset WHERE name = 'standard_90') , 1 , 10 , 5 ,3),
        ((SELECT id FROM ruleset WHERE name = 'standard_90') , 2 , 10 , 4 ,3),
        ((SELECT id FROM ruleset WHERE name = 'standard_90') , 3 , 10 , 3 ,3),
        ((SELECT id FROM ruleset WHERE name = 'standard_90') , 4 , 10 , 2 ,3),
        ((SELECT id FROM ruleset WHERE name = 'standard_90') , 5 , 10 , 1 ,3),
        ((SELECT id FROM ruleset WHERE name = 'standard_90') , 6 , 10 , 0 ,3),
        ((SELECT id FROM ruleset WHERE name = 'standard_90') , 7 , 10 , 0 ,3),
        ((SELECT id FROM ruleset WHERE name = 'standard_90') , 8 , 10 , 0 ,3),
        ((SELECT id FROM ruleset WHERE name = 'standard_90') , 9 , 10 , 0 ,3)
        ON CONFLICT(ruleset_id , phase_number) DO NOTHING;


--  track

INSERT INTO track (name , allows_rest , description )
VALUES ('no_sugar' , false , 'cut sugar get better'),
        ('no_junk' , false , 'Bunk the junk'),
        ('workout' , true , 'Get jacked in 90 days'),
        ('deep_work' , true , 'Be focused'),
        ('ALL' , true , 'Better you think before choosing this')
        ON CONFLICT (name) DO NOTHING;