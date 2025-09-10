import { 
  users, systemStatus, intrusionEvents, alerts, droneStatus, 
  communityMessages, blogPosts, userPosts, aiConversations,
  type User, type InsertUser, type SystemStatus, type IntrusionEvent, 
  type Alert, type DroneStatus, type CommunityMessage, type BlogPost, 
  type UserPost, type AiConversation, type InsertBlogPost, 
  type InsertUserPost, type InsertAiConversation
} from "@shared/schema";
import { db } from "./db";
import { eq, desc } from "drizzle-orm";

export interface IStorage{
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(insertUser: InsertUser): Promise<User>;
  
  getSystemStatus(): Promise<SystemStatus | undefined>;
  
  getIntrusionEvents(): Promise<IntrusionEvent[]>;
  
  getAlerts(): Promise<Alert[]>;
  
  getDroneStatus(): Promise<DroneStatus[]>;
  
  getCommunityMessages(): Promise<CommunityMessage[]>;
  
  getBlogPosts(): Promise<BlogPost[]>;
  createBlogPost(insertBlogPost: InsertBlogPost): Promise<BlogPost>;
  
  getUserPosts(): Promise<UserPost[]>;
  createUserPost(insertUserPost: InsertUserPost): Promise<UserPost>;

  getAiConversations(userId: string): Promise<AiConversation[]>;
  createAiConversation(insertAiConversation: InsertAiConversation): Promise<AiConversation>;
}

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user || undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db
      .insert(users)
      .values(insertUser)
      .returning();
    return user;
  }

  async getSystemStatus(): Promise<SystemStatus | undefined> {
    const [status] = await db.select().from(systemStatus).limit(1);
    return status || undefined;
  }

  async getIntrusionEvents(): Promise<IntrusionEvent[]> {
    return await db.select().from(intrusionEvents).orderBy(desc(intrusionEvents.timestamp));
  }

  async getAlerts(): Promise<Alert[]> {
    return await db.select().from(alerts).orderBy(desc(alerts.timestamp));
  }

  async getDroneStatus(): Promise<DroneStatus[]> {
    return await db.select().from(droneStatus).orderBy(desc(droneStatus.lastUpdate));
  }

  async getCommunityMessages(): Promise<CommunityMessage[]> {
    return await db.select().from(communityMessages).orderBy(desc(communityMessages.timestamp));
  }

  async getBlogPosts(): Promise<BlogPost[]> {
    return await db.select().from(blogPosts).orderBy(desc(blogPosts.timestamp));
  }

  async createBlogPost(insertBlogPost: InsertBlogPost): Promise<BlogPost> {
    const [post] = await db
      .insert(blogPosts)
      .values(insertBlogPost)
      .returning();
    return post;
  }

  async getUserPosts(): Promise<UserPost[]> {
    return await db.select().from(userPosts).orderBy(desc(userPosts.timestamp));
  }

  async createUserPost(insertUserPost: InsertUserPost): Promise<UserPost> {
    const [post] = await db
      .insert(userPosts)
      .values(insertUserPost)
      .returning();
    return post;
  }

  async getAiConversations(userId: string): Promise<AiConversation[]> {
    return await db.select().from(aiConversations)
      .where(eq(aiConversations.userId, userId))
      .orderBy(desc(aiConversations.timestamp));
  }

  async createAiConversation(insertAiConversation: InsertAiConversation): Promise<AiConversation> {
    const [conversation] = await db
      .insert(aiConversations)
      .values(insertAiConversation)
      .returning();
    return conversation;
  }
}

export const storage = new DatabaseStorage();
