/**
 * Core application types for MagicAppDev platform
 */

import type { Id, Timestamp } from "./common.types";

/** User account */
export interface User {
  id: Id;
  email: string;
  name: string;
  avatarUrl?: string;
  role: "admin" | "user";
  hasPassword?: boolean;
  profile?: Profile;
  isPro?: boolean;
  plan?: "free" | "pro" | "lifetime";
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** User profile */
export interface Profile {
  id: Id;
  userId: Id;
  bio?: string;
  website?: string;
  location?: string;
  region?: string;
  githubUsername?: string;
  twitterUsername?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** Project status */
export type ProjectStatus = "draft" | "active" | "archived" | "deployed";

/** Project framework */
export type ProjectFramework =
  | "react"
  | "react-native"
  | "expo"
  | "next"
  | "nextjs"
  | "remix"
  | "ionic"
  | "cloudflare-workers";

/** Project configuration */
export interface ProjectConfig {
  framework: ProjectFramework;
  typescript: boolean;
  styling: "tailwind" | "nativewind" | "styled-components" | "css";
  stateManagement?: "zustand" | "jotai" | "redux" | "context";
  navigation?: "expo-router" | "react-navigation" | "next-router";
  testing?: "vitest" | "jest" | "none";
}

/** Project */
export interface Project {
  id: Id;
  userId: Id;
  name: string;
  slug: string;
  description?: string;
  status: ProjectStatus;
  templateId?: string;
  config: ProjectConfig;
  githubUrl?: string;
  deploymentUrl?: string;
  shareEnabled?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** Template category */
export type TemplateCategory = "app" | "component" | "screen" | "api";

/** Template */
export interface Template {
  id: Id;
  name: string;
  slug: string;
  description: string;
  category: TemplateCategory;
  framework: ProjectFramework;
  version: string;
  files: TemplateFile[];
  variables: TemplateVariable[];
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** Template file */
export interface TemplateFile {
  path: string;
  content: string;
  isOptional?: boolean;
}

/** Template variable */
export interface TemplateVariable {
  name: string;
  description: string;
  type: "string" | "boolean" | "number" | "select";
  default?: string | boolean | number;
  options?: string[];
  required?: boolean;
}

/** Deployment provider */
export type DeploymentProvider =
  "cloudflare-pages" | "cloudflare-workers" | "vercel" | "netlify" | "expo-eas";

/** Deployment status */
export type DeploymentStatus =
  "pending" | "building" | "deploying" | "success" | "failed" | "cancelled";

/** Deployment */
export interface Deployment {
  id: Id;
  projectId: Id;
  provider: DeploymentProvider;
  status: DeploymentStatus;
  url?: string;
  commitHash?: string;
  branch?: string;
  logs?: string;
  startedAt: Timestamp;
  completedAt?: Timestamp;
}

/** Canonical AI provider union used across API, BYOK, and chat. */
export type AiProvider =
  | "workers-ai"
  | "openai"
  | "anthropic"
  | "deepseek"
  | "groq"
  | "opencode"
  | "custom"
  | "gemini"
  | "openrouter";

/** AI Provider type — BYOK providers that can store a user API key. */
export type AIProviderType = Exclude<AiProvider, "workers-ai">;

/** User AI Key */
export interface UserAiKey {
  id: Id;
  userId: Id;
  provider: AIProviderType;
  apiKey: string;
  baseUrl?: string;
  modelName?: string;
  isDefault?: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

/** New User AI Key input */
export interface NewUserAiKey {
  provider: AIProviderType;
  apiKey: string;
  baseUrl?: string;
  modelName?: string;
  isDefault?: boolean;
}
