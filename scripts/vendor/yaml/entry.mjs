// The parts of the yaml library the domain profiles use (js/profile.js), as window.YAML: a document with the
// position of every value, so that a mistake in a profile is shown at its line and column.
import { parseDocument, LineCounter, isMap, isSeq, isScalar, isPair, isAlias } from 'yaml';
window.YAML = { parseDocument, LineCounter, isMap, isSeq, isScalar, isPair, isAlias };
