CREATE TABLE subscriptions(user_sub TEXT PRIMARY KEY,plan TEXT NOT NULL CHECK(plan IN ('creator','creator-year')),valid_until INTEGER NOT NULL);
CREATE TABLE permits(id TEXT PRIMARY KEY,user_sub TEXT NOT NULL,session_id TEXT NOT NULL,request_key TEXT NOT NULL,count INTEGER NOT NULL,month TEXT NOT NULL,expires INTEGER NOT NULL,UNIQUE(user_sub,request_key));
CREATE TABLE batch_slots(permit TEXT NOT NULL REFERENCES permits(id),slot INTEGER NOT NULL,outcome TEXT NOT NULL CHECK(outcome IN ('pending','success','released')),PRIMARY KEY(permit,slot));
CREATE INDEX permit_month ON permits(user_sub, month);
