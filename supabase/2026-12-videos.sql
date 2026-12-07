-- Allow short videos in the photo bucket (2026-12)
-- Supabase > SQL Editor > New query > paste > Run. Safe to run again.
-- 50MB per file is the most the Supabase free plan allows.
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array[
      'image/jpeg', 'image/png', 'image/webp', 'image/gif',
      'video/mp4', 'video/quicktime', 'video/webm'
    ]
where id = 'media';

select id, file_size_limit, allowed_mime_types from storage.buckets where id = 'media';
