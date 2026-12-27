import type { Achievement, BossInfo, LevelPlan, Mineral, Theme, Transformation, Trinket, Upgrade } from "../game/types";
import { renameAll } from "../i18n/content";
import { requestJson } from "./client";

export const fetchMinerals = (baseUrl: string, fetchFn?: typeof fetch) =>
  requestJson<Mineral[]>(baseUrl, "/config/minerals", {}, fetchFn);

export const fetchUpgrades = (baseUrl: string, fetchFn?: typeof fetch) =>
  requestJson<Upgrade[]>(baseUrl, "/config/upgrades", {}, fetchFn).then((all) => renameAll(all, "enhancements"));

/** Live trinkets (the ones golden chests can drop). */
export const fetchTrinkets = (baseUrl: string, fetchFn?: typeof fetch) =>
  requestJson<Trinket[]>(baseUrl, "/config/trinkets?status=live", {}, fetchFn).then((all) => renameAll(all, "trinkets"));

/** Register 3 (all transformations; only live ones work in game). */
export const fetchTransformations = (baseUrl: string, fetchFn?: typeof fetch) =>
  requestJson<Transformation[]>(baseUrl, "/config/transformations", {}, fetchFn).then((all) => renameAll(all, "transformations"));

/** Register 4: live achievements. */
export const fetchAchievements = (baseUrl: string, fetchFn?: typeof fetch) =>
  requestJson<Achievement[]>(baseUrl, "/config/achievements?status=live", {}, fetchFn).then((all) => renameAll(all, "achievements"));

/** Level themes (for the practice menu). */
export const fetchThemes = (baseUrl: string, fetchFn?: typeof fetch) => requestJson<Theme[]>(baseUrl, "/config/themes", {}, fetchFn).then((all) => renameAll(all, "themes"));

/** Live bosses and their levels. */
export const fetchBosses = (baseUrl: string, fetchFn?: typeof fetch) => requestJson<BossInfo[]>(baseUrl, "/config/bosses", {}, fetchFn).then((all) => renameAll(all, "bosses"));

/** Fixed quotas per level. */
export const fetchLevelPlan = (baseUrl: string, fetchFn?: typeof fetch) => requestJson<LevelPlan>(baseUrl, "/config/levels", {}, fetchFn);
