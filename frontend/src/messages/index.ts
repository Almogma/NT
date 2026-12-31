import { accounts } from "./accounts";
import { agent } from "./agent";
import { alerts } from "./alerts";
import { calculator } from "./calculator";
import { cards } from "./cards";
import { ask } from "./ask";
import { allocation } from "./allocation";
import { analytics } from "./analytics";
import { verified } from "./verified";
import { checkout } from "./checkout";
import { collection } from "./collection";
import { command } from "./command";
import { common } from "./common";
import { credibility } from "./credibility";
import { crm } from "./crm";
import { door } from "./door";
import { ebay } from "./ebay";
import { explorer } from "./explorer";
import { evidence } from "./evidence";
import { feed } from "./feed";
import { glance } from "./glance";
import { hot } from "./hot";
import { identity } from "./identity";
import { market } from "./market";
import { msrp } from "./msrp";
import { orders } from "./orders";
import { personal } from "./personal";
import { products } from "./products";
import { reliable } from "./reliable";
import { routes } from "./routes";
import { sites } from "./sites";
import { suppliers } from "./suppliers";
import { system } from "./system";
import { intel } from "./intel";
import { launch } from "./launch";
import { lifecycle } from "./lifecycle";
import { telegram } from "./telegram";
import { trust } from "./trust";

/** Every text of the interface, as [English, Hebrew], so neither can be added without the other. */
export const messages = {
  ...common, ...accounts, ...cards, ...command, ...products, ...suppliers, ...market, ...msrp, ...calculator, ...credibility, ...crm, ...alerts, ...feed, ...system, ...personal, ...agent, ...trust, ...lifecycle, ...hot, ...collection, ...analytics, ...verified, ...ask, ...sites, ...launch, ...checkout, ...ebay, ...evidence, ...allocation, ...identity, ...routes, ...door, ...glance, ...explorer, ...telegram, ...orders, ...reliable, ...intel,
} as const;

export type Key = keyof typeof messages;
