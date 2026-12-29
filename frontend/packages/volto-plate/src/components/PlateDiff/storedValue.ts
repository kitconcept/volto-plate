/**
 * The Plate value of a stored version, as the history diff reads it.
 *
 * The diff renders the values it is given with the read-only renderer of the
 * page view. A site whose view repairs stored values before it renders them
 * replaces this module with one that does the same, so both versions are
 * compared as the view shows them.
 */
import type { Value } from 'platejs';

export const storedValue = (value: Value): Value => value;
