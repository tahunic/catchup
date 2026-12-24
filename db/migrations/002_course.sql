-- The course: one lesson per topic, always available, read in any order. Course lessons come from
-- db/seed/course and stay out of the dated feed. Weekly lessons and news keep in_course false.
alter table issues add column in_course boolean not null default false;
alter table issues add constraint issues_course_is_lesson
  check (not in_course or (kind = 'lesson' and topic_id is not null));
create unique index issues_course_topic on issues (topic_id) where in_course;
