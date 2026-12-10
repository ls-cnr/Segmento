// The parts of CodeMirror 6 the script editor of the Computed shapes (js/computed-ui.js) and the profile editor of
// the Script complex objects (js/profile-ui.js) use, as window.CM.
import { basicSetup } from 'codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { StreamLanguage, indentUnit } from '@codemirror/language';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { yaml } from '@codemirror/legacy-modes/mode/yaml';
import { setDiagnostics, lintGutter } from '@codemirror/lint';
import { indentWithTab } from '@codemirror/commands';
window.CM = { basicSetup, EditorView, EditorState, Compartment, keymap, indentWithTab, indentUnit, lua: () => StreamLanguage.define(lua), yaml: () => StreamLanguage.define(yaml), setDiagnostics, lintGutter };
