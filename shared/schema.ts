import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, integer, boolean, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  email: text("email").notNull().unique(),
});

export const systemStatus = pgTable("system_status", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  voltage: text("voltage").notNull(),
  current: text("current").notNull(),
  connectivity: integer("connectivity").notNull(),
  battery: integer("battery").notNull(),
  solar: integer("solar").notNull(),
  lastUpdate: timestamp("last_update").defaultNow(),
});

export const intrusionEvents = pgTable("intrusion_events", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  type: text("type").notNull(), 
  severity: text("severity").notNull(), 
  sector: text("sector").notNull(),
  zone: text("zone").notNull(),
  timestamp: timestamp("timestamp").defaultNow(),
  resolved: boolean("resolved").default(false),
  description: text("description"),
});

export const alerts = pgTable("alerts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  message: text("message").notNull(),
  severity: text("severity").notNull(), 
  timestamp: timestamp("timestamp").defaultNow(),
  dismissed: boolean("dismissed").default(false),
});

export const droneStatus = pgTable("drone_status", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  battery: integer("battery").notNull(),
  status: text("status").notNull(), 
  mission: text("mission"),
  lastUpdate: timestamp("last_update").defaultNow(),
});

export const communityMessages = pgTable("community_messages", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  sender: text("sender").notNull(),
  message: text("message").notNull(),
  timestamp: timestamp("timestamp").defaultNow(),
  priority: text("priority").default("normal"),
});

export const blogPosts = pgTable("blog_posts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  content: text("content").notNull(),
  author: text("author").notNull(),
  tags: text("tags").array(),
  timestamp: timestamp("timestamp").defaultNow(),
  likes: integer("likes").default(0),
  views: integer("views").default(0),
});

export const userPosts = pgTable("user_posts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id),
  content: text("content").notNull(),
  imageUrl: text("image_url"),
  timestamp: timestamp("timestamp").defaultNow(),
  likes: integer("likes").default(0),
  comments: integer("comments").default(0),
});

export const aiConversations = pgTable("ai_conversations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id),
  query: text("query").notNull(),
  response: text("response").notNull(),
  timestamp: timestamp("timestamp").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
  email: true,
});

export const insertIntrusionEventSchema = createInsertSchema(intrusionEvents).pick({
  type: true,
  severity: true,
  sector: true,
  zone: true,
  description: true,
});

export const insertAlertSchema = createInsertSchema(alerts).pick({
  title: true,
  message: true,
  severity: true,
});

export const insertCommunityMessageSchema = createInsertSchema(communityMessages).pick({
  sender: true,
  message: true,
  priority: true,
});

export const insertBlogPostSchema = createInsertSchema(blogPosts).pick({
  title: true,
  content: true,
  author: true,
  tags: true,
});

export const insertUserPostSchema = createInsertSchema(userPosts).pick({
  userId: true,
  content: true,
  imageUrl: true,
});

export const insertAiConversationSchema = createInsertSchema(aiConversations).pick({
  userId: true,
  query: true,
  response: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type SystemStatus = typeof systemStatus.$inferSelect;
export type IntrusionEvent = typeof intrusionEvents.$inferSelect;
export type Alert = typeof alerts.$inferSelect;
export type DroneStatus = typeof droneStatus.$inferSelect;
export type CommunityMessage = typeof communityMessages.$inferSelect;
export type BlogPost = typeof blogPosts.$inferSelect;
export type UserPost = typeof userPosts.$inferSelect;
export type AiConversation = typeof aiConversations.$inferSelect;
export type InsertIntrusionEvent = z.infer<typeof insertIntrusionEventSchema>;
export type InsertAlert = z.infer<typeof insertAlertSchema>;
export type InsertCommunityMessage = z.infer<typeof insertCommunityMessageSchema>;
export type InsertBlogPost = z.infer<typeof insertBlogPostSchema>;
export type InsertUserPost = z.infer<typeof insertUserPostSchema>;
export type InsertAiConversation = z.infer<typeof insertAiConversationSchema>;
