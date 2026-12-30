import { Account } from "../models/accounts";
import { City } from "../models/city";
import { escapeRegex } from "./listquery";

const cleanCity = (v: any) => String(v || "").trim().replace(/\s+/g, " ");
const cityKey = (v: any) => cleanCity(v).toLowerCase();

/** Matches a party's hand-typed city: letter case and extra spaces do not matter. */
export const cityRx = (city: string) => new RegExp(`^\\s*${escapeRegex(cleanCity(city)).replace(/ /g, "\\s+")}\\s*$`, "i");

/** Cities of a business by key: the City table, then those already typed on parties (most used spelling), less removed ones. */
const citiesOf = async (admin: any): Promise<Map<string, string>> => {
  const [saved, typed]: any[] = await Promise.all([
    City.find({ admin }).select("name key status").lean(),
    Account.aggregate([
      { $match: { admin, status: true, city: { $nin: [null, ""] } } },
      { $group: { _id: "$city", n: { $sum: 1 } } },
      { $sort: { n: -1, _id: 1 } },
    ]),
  ]);
  const removed = new Set(saved.filter((c: any) => c.status === false).map((c: any) => c.key));
  const map = new Map<string, string>();
  [...saved.map((c: any) => c.name), ...typed.map((r: any) => r._id)].forEach((c) => {
    if (cityKey(c) && !removed.has(cityKey(c)) && !map.has(cityKey(c))) map.set(cityKey(c), cleanCity(c));
  });
  return map;
};

export const listCities = async (admin: any): Promise<string[]> =>
  [...(await citiesOf(admin)).values()].sort((a, b) => a.localeCompare(b));

/** Adds a city once (a removed one comes back); a city already known returns in its known spelling. */
export const addCity = async (admin: any, name: any): Promise<string> => {
  const text = cleanCity(name);
  if (!text) throw new Error("City name is required.");
  const key = cityKey(text);
  const known = (await citiesOf(admin)).get(key) || text;
  await City.updateOne({ admin, key }, { $set: { name: known, status: true } }, { upsert: true });
  return known;
};

/** Takes a city off the list; parties keep what they have. Returns the names of parties still using it. */
export const removeCity = async (admin: any, name: any): Promise<string[]> => {
  const text = cleanCity(name);
  if (!text) throw new Error("City name is required.");
  await City.updateOne({ admin, key: cityKey(text) }, { $set: { status: false }, $setOnInsert: { name: text } }, { upsert: true });
  const parties: any[] = await Account.find({ admin, status: true, city: cityRx(text) }).select("name").sort({ name: 1 }).lean();
  return parties.map((p) => p.name || "-");
};
