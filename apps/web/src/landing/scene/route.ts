// The path a collected bag travels from the station to the collection center.
import { CatmullRomCurve3, Vector3 } from "three";

export const ROUTE = new CatmullRomCurve3([
  new Vector3(4.95, 0.04, 1.6),
  new Vector3(8.5, 0.04, 4.4),
  new Vector3(12.5, 0.04, 5.6),
  new Vector3(15.8, 0.04, 6.4),
  new Vector3(17.4, 0.04, 7.6),
]);

export const ROUTE_DASHES = 46;
