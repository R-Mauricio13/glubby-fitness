import { roundTo, type Unit } from './util';

/**
 * Units per kind (PRD "Units"): body weight and lifting each have a setting, and an exercise (later a machine) can
 * override the lifting one. Every set and weigh-in stores the unit it was typed in, and screens convert to the unit being
 * viewed, so switching only changes the view. Numbers typed in the unit being viewed show exactly as typed; converted
 * ones are rounded for display (lifts to 1 lb / 0.5 kg, body weight to 0.1). Sums and e1RM use the unrounded value.
 */
export type { Unit };
export const KG_PER_LB = 0.45359237;
export const isUnit = (u: unknown): u is Unit => u === 'lb' || u === 'kg';
/** A stored unit, or `or` for a row that has none (from an older app that never said). */
export const unitOr = (u: unknown, or: Unit): Unit => (isUnit(u) ? u : or);

/** Where a row doesn't say its unit (it shouldn't happen after the v10 update), it's taken as already in the one shown. */
type From = Unit | string | null | undefined;

/** The same weight in another unit, unrounded. */
export const convert = (w: number, from: From, to: Unit) => (!isUnit(from) || from === to ? w : to === 'kg' ? w * KG_PER_LB : w / KG_PER_LB);

/** A lift's weight as shown in `to`: as typed in the same unit, else to the nearest 1 lb or 0.5 kg. */
export function liftIn(w: number, from: From, to: Unit): number;
export function liftIn(w: number | null | undefined, from: From, to: Unit): number | null;
export function liftIn(w: number | null | undefined, from: From, to: Unit) {
  if (w == null) return null;
  return !isUnit(from) || from === to ? w : roundTo(convert(w, from, to), to === 'kg' ? 0.5 : 1);
}

/** A body weight as shown in `to`: as typed in the same unit, else to 0.1. */
export const bodyIn = (w: number, from: From, to: Unit) => (!isUnit(from) || from === to ? w : Math.round(convert(w, from, to) * 10) / 10);

/** What can set a lifting unit of its own: an exercise, and (from the machines work) a machine. NULL or '' follow. */
type HasUnit = { unit?: string | null } | null | undefined;
/**
 * The unit an exercise is lifted in: the machine's own unit, else the exercise's, else the lifting setting. Plates, the
 * steppers, warm-ups and "last time" in the workout all use it.
 */
export const exerciseUnit = (ex: HasUnit, lifting: Unit, machine?: HasUnit): Unit =>
  isUnit(machine?.unit) ? machine.unit : isUnit(ex?.unit) ? ex.unit : lifting;

/** SQL: a set's weight in kg, for comparing sets typed in different units. `a` is the session_sets alias. */
export const kgSql = (a: string) => `(${a}.weight * CASE WHEN ${a}.unit = 'lb' THEN ${KG_PER_LB} ELSE 1 END)`;

/** Weigh-ins as shown in `to`. `or`: the unit of rows that don't say (a friend's come in their owner's unit). */
export const weighinsIn = <T extends { weight: number; unit?: unknown }>(rows: T[], to: Unit, or: Unit = to) =>
  rows.map(r => ({ ...r, weight: bodyIn(r.weight, unitOr(r.unit, or), to) }));
