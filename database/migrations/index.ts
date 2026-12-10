import { migration as createUsersTable } from "./0001_01_01_000000_create_users_table";
import { migration as createSessionsTable } from "./0001_01_01_000001_create_sessions_table";
import { migration as createCacheTable } from "./0001_01_01_000002_create_cache_table";
import { migration as createJobsTable } from "./0001_01_01_000003_create_jobs_table";
import { migration as createPostsTable } from "./0001_01_01_000004_create_posts_table";
import { migration as createFeaturesTable } from "./0001_01_01_000005_create_features_table";
import { migration as createWorkflowsTable } from "./0001_01_01_000006_create_workflows_table";
import { migration as createNotificationsTable } from "./0001_01_01_000007_create_notifications_table";

export const migrations = [
  createUsersTable,
  createSessionsTable,
  createCacheTable,
  createJobsTable,
  createPostsTable,
  createFeaturesTable,
  createWorkflowsTable,
  createNotificationsTable,
];
