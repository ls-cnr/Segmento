// The parts of CodeMirror 6 the script editor of the Computed shapes uses (js/script-editor.js), as window.CM.
import { basicSetup } from 'codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { StreamLanguage, indentUnit } from '@codemirror/language';
import { lua } from '@codemirror/legacy-modes/mode/lua';
import { setDiagnostics, lintGutter } from '@codemirror/lint';
import { indentWithTab } from '@codemirror/commands';
window.CM = { basicSetup, EditorView, EditorState, Compartment, keymap, indentWithTab, indentUnit, lua: () => StreamLanguage.define(lua), setDiagnostics, lintGutter };
