import { v } from "convex/values";

export const modeValidator = v.union(v.literal("simple"), v.literal("advanced"));

export const resultValidator = v.union(v.literal("FT"), v.literal("AET"), v.literal("PK"));
