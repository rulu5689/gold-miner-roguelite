import type { Mineral, Trinket, Upgrade } from "../game/types";
import { requestJson } from "./client";

export const fetchMinerals = (baseUrl: string, fetchFn?: typeof fetch) =>
  requestJson<Mineral[]>(baseUrl, "/config/minerals", {}, fetchFn);

export const fetchUpgrades = (baseUrl: string, fetchFn?: typeof fetch) =>
  requestJson<Upgrade[]>(baseUrl, "/config/upgrades", {}, fetchFn);

/** Live trinkets (the ones golden chests can drop). */
export const fetchTrinkets = (baseUrl: string, fetchFn?: typeof fetch) =>
  requestJson<Trinket[]>(baseUrl, "/config/trinkets?status=live", {}, fetchFn);
