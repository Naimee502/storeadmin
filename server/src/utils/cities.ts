import { Account } from "../models/accounts";
import { City } from "../models/city";

const cleanCity = (v: any) => String(v || "").trim().replace(/\s+/g, " ");
const cityKey = (v: any) => cleanCity(v).toLowerCase();

/** Cities of a business by key: the City table, then those already typed on parties (most used spelling). */
const citiesOf = async (admin: any): Promise<Map<string, string>> => {
  const [saved, typed]: any[] = await Promise.all([
    City.find({ admin }).select("name").lean(),
    Account.aggregate([
      { $match: { admin, status: true, city: { $nin: [null, ""] } } },
      { $group: { _id: "$city", n: { $sum: 1 } } },
      { $sort: { n: -1, _id: 1 } },
    ]),
  ]);
  const map = new Map<string, string>();
  [...saved.map((c: any) => c.name), ...typed.map((r: any) => r._id)].forEach((c) => {
    if (cityKey(c) && !map.has(cityKey(c))) map.set(cityKey(c), cleanCity(c));
  });
  return map;
};

export const listCities = async (admin: any): Promise<string[]> =>
  [...(await citiesOf(admin)).values()].sort((a, b) => a.localeCompare(b));

/** Adds a city once; a city already known comes back in its known spelling. */
export const addCity = async (admin: any, name: any): Promise<string> => {
  const text = cleanCity(name);
  if (!text) throw new Error("City name is required.");
  const key = cityKey(text);
  const known = (await citiesOf(admin)).get(key) || text;
  await City.updateOne({ admin, key }, { $setOnInsert: { name: known } }, { upsert: true });
  return known;
};
