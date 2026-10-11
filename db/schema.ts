import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
export const records = sqliteTable('community_records', { id: text('id').primaryKey(), kind: text('kind').notNull(), owner: text('owner').notNull(), data: text('data').notNull(), created: integer('created').notNull() });
