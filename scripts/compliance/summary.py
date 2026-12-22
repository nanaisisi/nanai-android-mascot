"""
scripts/compliance/summary.py

SUMMARY.md updates.
"""

import os


PLATFORM_SCOPE_ORDER = ("全OS共通", "Desktop専用", "Win32専用", "OS代替仕様", "Android固有")


def _ordered_platform_scopes(platform_scopes):
    order_map = {name: idx for idx, name in enumerate(PLATFORM_SCOPE_ORDER)}
    return sorted(
        platform_scopes.items(),
        key=lambda kv: (order_map.get(kv[0], len(PLATFORM_SCOPE_ORDER)), kv[0]),
    )


def update_summary(category_stats, summary_path='docs/spec/SUMMARY.md', assurance_levels=None, exclusion_reasons=None, platform_scopes=None):
    lines = [
        "# ukadoc-spec & ukadoc-ssp 規格別 実装突合マスタサマリ",
        "",
        "各項目ファイルの公式仕様に対する実装状況の自動集計結果です。",
        "",
        "| 規格 (ukadoc-spec / ukadoc-ssp 層 + 1階層) | ✅ 実装済 | ⚠️ 一部対応 | ❌ 未実装 | ❓ 未確認 | ➖ 対象外 | 対象合計 | 合計 | 実装率 |",
        "| :--- | --------: | ----------: | --------: | --------: | --------: | -------: | ---: | -----: |"
    ]

    tot_ok = tot_partial = tot_ng = tot_unk = tot_excl = tot_applicable = tot_all = 0

    for cat in sorted(category_stats.keys()):
        st = category_stats[cat]
        ok, partial, ng, unk, total = st["✅"], st["⚠️"], st["❌"], st["❓"], st["合計"]
        excl = st.get("➖", 0)
        applicable = max(0, total - excl)
        tot_ok += ok
        tot_partial += partial
        tot_ng += ng
        tot_unk += unk
        tot_excl += excl
        tot_applicable += applicable
        tot_all += total
        rate = f"{(ok / applicable * 100):.1f}%" if applicable > 0 else "-"
        lines.append(
            f"| {cat:<36} | {ok:9d} | {partial:11d} | {ng:9d} | {unk:9d} | {excl:9d} | {applicable:8d} | {total:4d} | {rate:>6} |"
        )

    tot_rate = f"{(tot_ok / tot_applicable * 100):.1f}%" if tot_applicable > 0 else "-"
    lines.append(
        f"| **合計** | {tot_ok:9d} | {tot_partial:11d} | {tot_ng:9d} | {tot_unk:9d} | {tot_excl:9d} | {tot_applicable:8d} | {tot_all:4d} | {tot_rate:>6} |"
    )

    if assurance_levels:
        l4 = assurance_levels.get("L4", 0)
        l3 = assurance_levels.get("L3", 0)
        l2 = assurance_levels.get("L2_unverified", 0)
        l1 = assurance_levels.get("L1", 0)
        l0 = assurance_levels.get("L0", 0)
        ex = assurance_levels.get("excluded", tot_excl)
        conformance_verified = l3 + l4
        conf_rate = f"{(conformance_verified / tot_applicable * 100):.1f}%" if tot_applicable > 0 else "-"
        lines.extend([
            "",
            "## 実装適合（保証レベル）サマリ",
            "",
            f"実装対象 {tot_applicable} 件に対する実装適合確認済（`L3` + `L4`）は **{conformance_verified} 件（{conf_rate}）** です。",
            "",
            "| 保証レベル | 区分 | 件数 |",
            "| :--- | :--- | ---: |",
            f"| `L4` | E2E・適合テスト完全検証済 | {l4:d} |",
            f"| `L3` | 実装適合確認済（仕様1対1検証） | {l3:d} |",
            f"| `L2` | 自動検出済（適合未検証） | {l2:d} |",
            f"| `L1` | 一部対応・読込のみ | {l1:d} |",
            f"| `L0` | 未実装 | {l0:d} |",
            f"| `N/A` | 仕様対応除外（対象外） | {ex:d} |",
        ])

    if exclusion_reasons:
        lines.extend([
            "",
            "## 仕様対応除外（対象外）内訳",
            "",
            "| 除外カテゴリ | 件数 |",
            "| :--- | ---: |",
        ])
        for rcat, rcnt in sorted(exclusion_reasons.items(), key=lambda kv: (-kv[1], kv[0])):
            lines.append(f"| {rcat} | {rcnt:d} |")

    if platform_scopes:
        lines.extend([
            "",
            "## プラットフォーム適用区分（OS 差）内訳",
            "",
            "実装対象項目（`対象合計`）における OS 適用区分別の集計です（未記載項目は `全OS共通` 扱い）。",
            "",
            "| プラットフォーム区分 | ✅ 実装済 | ⚠️ 一部対応 | ❌ 未実装 | ❓ 未確認 | 合計 |",
            "| :--- | --------: | ----------: | --------: | --------: | ---: |",
        ])
        for pscope, pst in _ordered_platform_scopes(platform_scopes):
            lines.append(
                f"| {pscope} | {pst.get('✅', 0):9d} | {pst.get('⚠️', 0):11d} | {pst.get('❌', 0):9d} | {pst.get('❓', 0):9d} | {pst.get('合計', 0):4d} |"
            )

    lines.extend([
        "",
        "## 注意",
        "",
        "- 実装率は **対象合計 (`合計 - ➖ 対象外`)** を分母として算出します。",
        "- `➖ 対象外` は **全対象 OS 共通で**意図的に仕様対応から除外した項目（ベースウェア責務外・非実装ドキュメント・SSP固有方針外・廃止仕様・アーキテクチャ制約）です（自動スキャンで上書きされません）。",
        "- 片側 OS のみ非対応・代替となる項目（Win32 専用 API、Desktop 専用機能、OS ネイティブ API 代替等）は `➖ 対象外` にせず、通常の対応状況を維持したうえで `- **プラットフォーム**:` メタデータで管理します。",
        "- `✅ 実装済` のうち個別適合検証が完了した項目は `- **保証レベル**: L3` / `L4` として区別し、キーワード自動検出のみの項目（`L2`）と分別して管理します。",
        "- `❌ 未実装` には、検索で見つからない項目 (処理が別名で存在する場合の見落とし) を含む場合があります。",
        "- `⚠️ 一部対応` のうち「読込のみ」は、値の読込までを確認し、動作への反映は未確認です。",
        ""
    ])

    summary_dir = os.path.dirname(summary_path)
    if summary_dir and not os.path.exists(summary_dir):
        os.makedirs(summary_dir, exist_ok=True)

    with open(summary_path, 'w', encoding='utf-8') as f:
        f.write("\n".join(lines))


def update_directory_summary(directory_stats, summary_path='docs/spec/DIRECTORY_SUMMARY.md'):
    lines = [
        "# ukadoc-spec & ukadoc-ssp ディレクトリ別 実装突合サマリ",
        "",
        "各ディレクトリ配下の仕様項目ファイルに対する実装状況の自動集計結果です（[SUMMARY.md](SUMMARY.md) のディレクトリ別詳細版）。実装率は `対象合計 (= 合計 - 対象外)` を分母に算出しています。",
        "",
        "| ディレクトリ | ✅ 実装済 | ⚠️ 一部対応 | ❌ 未実装 | ❓ 未確認 | ➖ 対象外 | 対象合計 | 合計 | 実装率 |",
        "| :--- | --------: | ----------: | --------: | --------: | --------: | -------: | ---: | -----: |"
    ]

    tot_ok = tot_partial = tot_ng = tot_unk = tot_excl = tot_applicable = tot_all = 0

    for d in sorted(directory_stats.keys()):
        st = directory_stats[d]
        ok, partial, ng, unk, total = st["✅"], st["⚠️"], st["❌"], st["❓"], st["合計"]
        excl = st.get("➖", 0)
        applicable = max(0, total - excl)
        tot_ok += ok
        tot_partial += partial
        tot_ng += ng
        tot_unk += unk
        tot_excl += excl
        tot_applicable += applicable
        tot_all += total
        rate = f"{(ok / applicable * 100):.1f}%" if applicable > 0 else "-"
        lines.append(
            f"| `{d}` | {ok:9d} | {partial:11d} | {ng:9d} | {unk:9d} | {excl:9d} | {applicable:8d} | {total:4d} | {rate:>6} |"
        )

    tot_rate = f"{(tot_ok / tot_applicable * 100):.1f}%" if tot_applicable > 0 else "-"
    lines.append(
        f"| **合計** | {tot_ok:9d} | {tot_partial:11d} | {tot_ng:9d} | {tot_unk:9d} | {tot_excl:9d} | {tot_applicable:8d} | {tot_all:4d} | {tot_rate:>6} |"
    )
    lines.append("")

    summary_dir = os.path.dirname(summary_path)
    if summary_dir and not os.path.exists(summary_dir):
        os.makedirs(summary_dir, exist_ok=True)

    with open(summary_path, 'w', encoding='utf-8') as f:
        f.write("\n".join(lines))
