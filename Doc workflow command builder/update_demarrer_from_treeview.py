#!/usr/bin/env python3
"""
Script d'automatisation E-Audit : Mise à jour de DemarrerMenu.tsx
à partir de l'arborescence TreeView validée dans l'étape
« 07. Intégration des commandes » (Workflow Command Builder).

Aucune dépendance externe requise (Python 3 bibliothèque standard uniquement).

Usage :
  python "Doc workflow command builder/update_demarrer_from_treeview.py"
  python "Doc workflow command builder/update_demarrer_from_treeview.py" --input "Doc workflow command builder/treeview_exemple.json" --dry-run
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import OrderedDict
from pathlib import Path
from typing import Any


BEGIN_MARKER = "// [BEGIN_CLIENT_WORKFLOWS]"
END_MARKER = "// [END_CLIENT_WORKFLOWS]"


def escape_template_literal(text: str) -> str:
    return text.replace("\\", "\\\\").replace("`", "\\`").replace("${", "\\${")


def escape_single_quote(text: str) -> str:
    return text.replace("\\", "\\\\").replace("'", "\\'")


def extract_tree_resources(
    node: dict[str, Any],
    parent_kind: str | None = None,
    command_lines: list[tuple[str, str]] | None = None,
    attached_documents: list[dict[str, Any]] | None = None,
    reference_examples: list[tuple[str, str]] | None = None,
) -> tuple[list[tuple[str, str]], list[dict[str, Any]], list[tuple[str, str]]]:
    if command_lines is None:
        command_lines = []
    if attached_documents is None:
        attached_documents = []
    if reference_examples is None:
        reference_examples = []

    if not node.get("checked", True):
        return command_lines, attached_documents, reference_examples

    kind = node.get("kind", "")

    if kind == "document_item":
        att = node.get("attachment")
        if isinstance(att, dict) and att.get("name"):
            attached_documents.append(att)
        return command_lines, attached_documents, reference_examples

    if kind == "example_item":
        parts: list[str] = []
        val = str(node.get("value", "") or "").strip()
        if val:
            parts.append(val)
        att = node.get("attachment")
        if isinstance(att, dict):
            ext = str(att.get("extractedText", "") or "").strip()
            if ext:
                parts.append(f"[Document: {att.get('name', 'doc')}] {ext[:2000]}")
            elif att.get("name"):
                parts.append(f"[Document: {att['name']}]")
        if parts:
            reference_examples.append((str(node.get("name", "Exemple")), " — ".join(parts)))
        return command_lines, attached_documents, reference_examples

    if kind == "command" or (
        parent_kind == "etape" and kind not in ("documents_group", "examples_group")
    ):
        key = str(node.get("name", "") or "").strip()
        val = str(node.get("value", "") or "").strip()
        if key:
            command_lines.append((key, val))

    for child in node.get("children", []) or []:
        if isinstance(child, dict):
            extract_tree_resources(
                child,
                parent_kind=kind,
                command_lines=command_lines,
                attached_documents=attached_documents,
                reference_examples=reference_examples,
            )

    return command_lines, attached_documents, reference_examples


def generate_modes_from_command(cmd: dict[str, Any]) -> dict[str, str]:
    tree = cmd.get("tree") or {}
    cmd_lines, _, ref_examples = extract_tree_resources(tree)

    normalized: list[str] = []
    for key, val in cmd_lines:
        clean_key = key if (key.startswith("[") and key.endswith("]")) else f"[{key}]"
        normalized.append(f"{clean_key} = {val}")

    if not any("[nature de [etape de mission]]" in line.lower() for line in normalized):
        normalized.append("[Nature de [Etape de mission]] = Workflow client")

    category = str(cmd.get("categoryName", "Catégorie Client") or "Catégorie Client").strip()
    etape = str(cmd.get("etapeName", "Étape client") or "Étape client").strip()
    if not any("[workflow client]" in line.lower() for line in normalized):
        normalized.append(f"[Workflow client] = {category} > {etape}")

    for idx, (_, content) in enumerate(ref_examples, start=1):
        normalized.append(f"[Exemple de reference {idx}] = {content}")

    normal_str = "\n".join(normalized)

    demo_lines = list(normalized)
    nb_idx = next((i for i, l in enumerate(demo_lines) if l.lower().startswith("[nb de lignes]")), -1)
    if nb_idx >= 0:
        demo_lines.insert(nb_idx + 1, "[Demo] = Activate")
    else:
        demo_lines.append("[Demo] = Activate")

    avance_lines = list(normalized)
    if not any(l.lower().startswith("[mode]") for l in avance_lines):
        avance_lines.insert(1 if len(avance_lines) > 1 else 0, "[Mode] = Avancé")

    guide_lines = list(normalized) + ["[Guide des commandes] : Activate"]

    return {
        "normal": normal_str,
        "demo": "\n".join(demo_lines),
        "avance": "\n".join(avance_lines),
        "guide-commandes": "\n".join(guide_lines),
    }


def render_client_section_ts(commands: list[dict[str, Any]]) -> str:
    if not commands:
        return ""

    grouped: OrderedDict[str, list[dict[str, Any]]] = OrderedDict()
    for cmd in commands:
        cat = str(cmd.get("categoryName", "Catégorie Client") or "Catégorie Client").strip()
        grouped.setdefault(cat, []).append(cmd)

    cycles_ts: list[str] = []
    for cat_idx, (cat_label, cmds) in enumerate(grouped.items(), start=1):
        tests_ts: list[str] = []
        for cmd_idx, cmd in enumerate(cmds, start=1):
            modes = generate_modes_from_command(cmd)
            _, attached_docs, _ = extract_tree_resources(cmd.get("tree") or {})
            docs_json = json.dumps(attached_docs, ensure_ascii=False)
            cmd_id = escape_single_quote(str(cmd.get("id") or f"wc_{cat_idx}_{cmd_idx}"))
            ref_code = escape_single_quote(str(cmd.get("referenceCode") or f"WC-{cmd_idx:02d}"))
            etape_label = escape_single_quote(str(cmd.get("etapeName") or f"Étape {cmd_idx}"))
            processus = escape_single_quote(str(cmd.get("processus") or "Processus client"))

            mode_entries = [
                ("normal", "Normal", modes["normal"]),
                ("demo", "Demo", modes["demo"]),
                ("avance", "Avancé", modes["avance"]),
                ("guide-commandes", "Guide des commandes", modes["guide-commandes"]),
            ]
            modes_ts = ",\n".join(
                f"""              {{
                id: '{m_id}',
                label: '{escape_single_quote(m_label)}',
                isClientWorkflow: true,
                attachedDocuments: {docs_json},
                command: `{escape_template_literal(m_cmd)}`,
              }}"""
                for m_id, m_label, m_cmd in mode_entries
            )

            tests_ts.append(
                f"""          {{
            id: '{cmd_id}',
            reference: '{ref_code}',
            label: '{etape_label}',
            processus: '{processus}',
            isClientWorkflow: true,
            attachedDocuments: {docs_json},
            command: `{escape_template_literal(modes['normal'])}`,
            modes: [
{modes_ts}
            ],
          }}"""
            )

        tests_joined = ",\n".join(tests_ts)
        cycles_ts.append(
            f"""        {{
          id: 'client-cat-{cat_idx}',
          label: '{escape_single_quote(cat_label)}',
          icon: <Briefcase className='w-4 h-4' />,
          tests: [
{tests_joined}
          ],
        }}"""
        )

    cycles_joined = ",\n".join(cycles_ts)
    return f"""  {{
    id: 'modelisation-client',
    label: 'Modélisation client',
    icon: <Cog className='w-4 h-4' />,
    phases: [
      {{
        id: 'workflow-client',
        label: 'Workflow client',
        cycles: [
{cycles_joined}
        ],
      }},
    ],
  }},"""


def update_demarrer_menu(demarrer_path: Path, commands: list[dict[str, Any]], dry_run: bool = False) -> bool:
    if not demarrer_path.exists():
        raise FileNotFoundError(f"Fichier DemarrerMenu introuvable : {demarrer_path}")

    source = demarrer_path.read_text(encoding="utf-8")
    generated_block = render_client_section_ts(commands)

    if BEGIN_MARKER in source and END_MARKER in source:
        pattern = re.compile(
            re.escape(BEGIN_MARKER) + r".*?" + re.escape(END_MARKER),
            re.DOTALL,
        )
        replacement = f"{BEGIN_MARKER}\n{generated_block}\n  {END_MARKER}" if generated_block else f"{BEGIN_MARKER}\n  {END_MARKER}"
        updated = pattern.sub(replacement, source, count=1)
    else:
        raise RuntimeError(
            f"Marqueurs {BEGIN_MARKER} / {END_MARKER} introuvables dans {demarrer_path}"
        )

    if dry_run:
        print(f"[DRY-RUN] {len(commands)} commande(s) prête(s) à être injectée(s) dans {demarrer_path}")
        print(generated_block[:800])
        return True

    demarrer_path.write_text(updated, encoding="utf-8")
    print(f"[OK] {len(commands)} commande(s) intégrée(s) dans {demarrer_path} (section Modélisation client > Workflow client)")
    return True


def main() -> int:
    repo_root = Path(__file__).resolve().parent.parent
    default_input = Path(__file__).resolve().parent / "validated_treeview.json"
    if not default_input.exists():
        default_input = Path(__file__).resolve().parent / "treeview_exemple.json"

    default_target = repo_root / "src" / "client" / "components" / "DemarrerMenu.tsx"

    parser = argparse.ArgumentParser(
        description="Met à jour DemarrerMenu.tsx depuis la TreeView validée du Workflow Command Builder."
    )
    parser.add_argument("--input", type=Path, default=default_input, help="Chemin du fichier JSON TreeView exporté")
    parser.add_argument("--target", type=Path, default=default_target, help="Chemin vers DemarrerMenu.tsx")
    parser.add_argument("--dry-run", action="store_true", help="Affiche l'aperçu sans modifier DemarrerMenu.tsx")
    args = parser.parse_args()

    if not args.input.exists():
        print(f"[ERREUR] Fichier JSON TreeView introuvable : {args.input}", file=sys.stderr)
        return 1

    raw = json.loads(args.input.read_text(encoding="utf-8"))
    if isinstance(raw, list):
        commands = raw
    elif isinstance(raw, dict) and isinstance(raw.get("commands"), list):
        commands = raw["commands"]
    else:
        print("[ERREUR] Format JSON invalide : liste ou objet { commands: [...] } attendu.", file=sys.stderr)
        return 1

    update_demarrer_menu(args.target, commands, dry_run=args.dry_run)
    return 0


if __name__ == "__main__":
    sys.exit(main())
