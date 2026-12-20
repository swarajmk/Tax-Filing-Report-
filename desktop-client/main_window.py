"""Main Windows Desktop Thick Client window for FintechDataLLC Tax Ledger & Pivot."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from PyQt6.QtCore import QDate, Qt
from PyQt6.QtWidgets import (
    QAbstractItemView,
    QCheckBox,
    QComboBox,
    QDateEdit,
    QFileDialog,
    QFrame,
    QHBoxLayout,
    QHeaderView,
    QLabel,
    QLineEdit,
    QMainWindow,
    QMessageBox,
    QPushButton,
    QSpinBox,
    QSplitter,
    QTabWidget,
    QTableWidget,
    QTableWidgetItem,
    QVBoxLayout,
    QWidget,
)

from api_client import MidTierClient, MidTierError
from side_drawer import SideDrawerWidget

SORT_COLUMN_KEYS = [
    "item_id",
    "purchase_date",
    "description",
    "category",
    "amount",
    "card_used",
]


def fmt_money(value: float) -> str:
    return f"${float(value or 0.0):,.2f}"


class MainWindow(QMainWindow):
    """FintechDataLLC Windows Thick Client communicating exclusively with the Mid-Tier REST API."""

    def __init__(self, api_client: MidTierClient | None = None) -> None:
        super().__init__()
        self.api = api_client or MidTierClient()
        self.setWindowTitle("FintechDataLLC · Tax Ledger & Pivot Client")
        self.resize(1380, 840)

        # Pagination & sorting state
        self.current_page = 1
        self.page_size = 25
        self.total_pages = 1
        self.total_count = 0
        self.sort_by = "item_id"
        self.sort_dir = "desc"
        self.current_records: list[dict[str, Any]] = []
        self.last_pivot: dict[str, Any] | None = None

        self._build_ui()
        self.refresh_all(show_errors=False)

    def _build_ui(self) -> None:
        central = QWidget()
        self.setCentralWidget(central)
        outer = QVBoxLayout(central)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.setSpacing(0)

        # --- Top Application Header & Mid-Tier Connection Bar ---
        header = QFrame()
        header.setObjectName("HeaderBar")
        header_layout = QHBoxLayout(header)
        header_layout.setContentsMargins(20, 12, 20, 12)
        header_layout.setSpacing(14)

        brand_box = QVBoxLayout()
        brand_box.setSpacing(1)
        title = QLabel("FintechDataLLC")
        title.setObjectName("BrandTitle")
        subtitle = QLabel("WINDOWS THICK CLIENT · MID-TIER REST")
        subtitle.setObjectName("BrandSubtitle")
        brand_box.addWidget(title)
        brand_box.addWidget(subtitle)
        header_layout.addLayout(brand_box)
        header_layout.addSpacing(12)

        url_lbl = QLabel("Mid-Tier URL:")
        url_lbl.setObjectName("MutedLabel")
        header_layout.addWidget(url_lbl)

        self.server_url_input = QLineEdit(self.api.base_url)
        self.server_url_input.setFixedWidth(235)
        self.server_url_input.returnPressed.connect(self._reconnect_server)
        header_layout.addWidget(self.server_url_input)

        connect_btn = QPushButton("Connect")
        connect_btn.setObjectName("SmallBtn")
        connect_btn.clicked.connect(self._reconnect_server)
        header_layout.addWidget(connect_btn)

        self.status_badge = QLabel("Connecting...")
        self.status_badge.setObjectName("StatusOk")
        header_layout.addWidget(self.status_badge)

        header_layout.addStretch()

        self.import_csv_btn = QPushButton("Import CSV")
        self.import_csv_btn.clicked.connect(self._handle_import_csv)
        header_layout.addWidget(self.import_csv_btn)

        self.consolidate_btn = QPushButton("Consolidate by Category")
        self.consolidate_btn.setObjectName("PivotBtn")
        self.consolidate_btn.clicked.connect(self.open_category_pivot)
        header_layout.addWidget(self.consolidate_btn)

        self.add_new_btn = QPushButton("+ Add New")
        self.add_new_btn.setObjectName("PrimaryBtn")
        self.add_new_btn.clicked.connect(self.open_add_drawer)
        header_layout.addWidget(self.add_new_btn)

        outer.addWidget(header)

        # --- Body Workspace ---
        body = QWidget()
        body_layout = QVBoxLayout(body)
        body_layout.setContentsMargins(20, 16, 20, 16)
        body_layout.setSpacing(14)

        # KPI Cards Strip
        kpi_row = QHBoxLayout()
        kpi_row.setSpacing(12)
        self.kpi_total_records = self._make_kpi_card("Total Records", "0")
        self.kpi_filtered_spend = self._make_kpi_card("Filtered Amount", "$0.00")
        self.kpi_avg_spend = self._make_kpi_card("Average Purchase", "$0.00")
        self.kpi_linked_proofs = self._make_kpi_card("Linked URLs / Files", "0")
        for card in (
            self.kpi_total_records[0],
            self.kpi_filtered_spend[0],
            self.kpi_avg_spend[0],
            self.kpi_linked_proofs[0],
        ):
            kpi_row.addWidget(card)
        body_layout.addLayout(kpi_row)

        # Shared Filter / Read-by-Input Bar
        filter_bar = QFrame()
        filter_bar.setObjectName("PanelCard")
        fl = QHBoxLayout(filter_bar)
        fl.setContentsMargins(14, 10, 14, 10)
        fl.setSpacing(10)

        self.search_input = QLineEdit()
        self.search_input.setPlaceholderText("Search ID, description, category, card, or URL...")
        self.search_input.returnPressed.connect(self._apply_filters)
        fl.addWidget(self.search_input, 2)

        self.cat_filter = QComboBox()
        self.cat_filter.addItem("All Categories", "")
        self.cat_filter.currentIndexChanged.connect(self._apply_filters)
        fl.addWidget(self.cat_filter, 1)

        self.card_filter = QComboBox()
        self.card_filter.addItem("All Cards", "")
        self.card_filter.currentIndexChanged.connect(self._apply_filters)
        fl.addWidget(self.card_filter, 1)

        self.date_range_check = QCheckBox("Date Range")
        self.date_range_check.stateChanged.connect(self._toggle_date_inputs)
        fl.addWidget(self.date_range_check)

        self.start_date_input = QDateEdit()
        self.start_date_input.setCalendarPopup(True)
        self.start_date_input.setDisplayFormat("yyyy-MM-dd")
        self.start_date_input.setDate(QDate(QDate.currentDate().year(), 1, 1))
        self.start_date_input.setEnabled(False)
        fl.addWidget(self.start_date_input)

        self.end_date_input = QDateEdit()
        self.end_date_input.setCalendarPopup(True)
        self.end_date_input.setDisplayFormat("yyyy-MM-dd")
        self.end_date_input.setDate(QDate.currentDate())
        self.end_date_input.setEnabled(False)
        fl.addWidget(self.end_date_input)

        query_btn = QPushButton("Search")
        query_btn.setObjectName("SmallBtn")
        query_btn.clicked.connect(self._apply_filters)
        fl.addWidget(query_btn)

        reset_btn = QPushButton("Reset")
        reset_btn.setObjectName("SmallBtn")
        reset_btn.clicked.connect(self._reset_filters)
        fl.addWidget(reset_btn)

        body_layout.addWidget(filter_bar)

        # Tabs: [1] Paginated Ledger Grid + Resizable Side Drawer, [2] Consolidated Category Pivot
        self.tabs = QTabWidget()
        self.tabs.addTab(self._build_ledger_tab(), "Ledger Grid & Side Drawer")
        self.tabs.addTab(self._build_pivot_tab(), "Category Pivot Consolidation")
        body_layout.addWidget(self.tabs, 1)

        outer.addWidget(body, 1)

    def _make_kpi_card(self, title: str, initial: str) -> tuple[QFrame, QLabel]:
        frame = QFrame()
        frame.setObjectName("KpiCard")
        lay = QVBoxLayout(frame)
        lay.setContentsMargins(16, 12, 16, 12)
        lay.setSpacing(4)
        t = QLabel(title)
        t.setObjectName("KpiTitle")
        v = QLabel(initial)
        v.setObjectName("KpiValue")
        lay.addWidget(t)
        lay.addWidget(v)
        return frame, v

    def _build_ledger_tab(self) -> QWidget:
        tab = QWidget()
        tab_layout = QVBoxLayout(tab)
        tab_layout.setContentsMargins(0, 8, 0, 0)

        self.splitter = QSplitter(Qt.Orientation.Horizontal)
        self.splitter.setChildrenCollapsible(False)

        # Left pane: Grid + Pagination Bar
        left_pane = QFrame()
        left_pane.setObjectName("PanelCard")
        left_layout = QVBoxLayout(left_pane)
        left_layout.setContentsMargins(14, 12, 14, 12)
        left_layout.setSpacing(10)

        # Table header bar
        grid_top = QHBoxLayout()
        self.grid_summary_label = QLabel("Tax Records")
        self.grid_summary_label.setObjectName("SectionHeading")
        grid_top.addWidget(self.grid_summary_label)
        grid_top.addStretch()

        export_ledger_btn = QPushButton("Export Ledger CSV")
        export_ledger_btn.setObjectName("SmallBtn")
        export_ledger_btn.clicked.connect(self._handle_export_ledger_csv)
        grid_top.addWidget(export_ledger_btn)

        refresh_btn = QPushButton("Refresh")
        refresh_btn.setObjectName("SmallBtn")
        refresh_btn.clicked.connect(lambda: self.refresh_all(show_errors=True))
        grid_top.addWidget(refresh_btn)
        left_layout.addLayout(grid_top)

        # Data Grid
        self.table = QTableWidget(0, 8)
        self.table.setHorizontalHeaderLabels(
            ["ID", "Date", "Description", "Category", "Amount", "Card Used", "URL / File", "Actions"]
        )
        self.table.setAlternatingRowColors(True)
        self.table.setSelectionBehavior(QAbstractItemView.SelectionBehavior.SelectRows)
        self.table.setSelectionMode(QAbstractItemView.SelectionMode.SingleSelection)
        self.table.setEditTriggers(QAbstractItemView.EditTrigger.NoEditTriggers)
        self.table.verticalHeader().setVisible(False)
        self.table.verticalHeader().setDefaultSectionSize(44)

        hdr = self.table.horizontalHeader()
        hdr.setSectionResizeMode(0, QHeaderView.ResizeMode.ResizeToContents)
        hdr.setSectionResizeMode(1, QHeaderView.ResizeMode.ResizeToContents)
        hdr.setSectionResizeMode(2, QHeaderView.ResizeMode.Stretch)
        hdr.setSectionResizeMode(3, QHeaderView.ResizeMode.ResizeToContents)
        hdr.setSectionResizeMode(4, QHeaderView.ResizeMode.ResizeToContents)
        hdr.setSectionResizeMode(5, QHeaderView.ResizeMode.ResizeToContents)
        hdr.setSectionResizeMode(6, QHeaderView.ResizeMode.ResizeToContents)
        hdr.setSectionResizeMode(7, QHeaderView.ResizeMode.Fixed)
        self.table.setColumnWidth(7, 150)

        hdr.sectionClicked.connect(self._on_header_clicked)
        self.table.cellDoubleClicked.connect(self._on_row_double_clicked)
        left_layout.addWidget(self.table, 1)

        # Bottom Pagination Bar (built for 10,000+ rows)
        pag_row = QHBoxLayout()
        pag_row.setSpacing(8)
        rows_lbl = QLabel("Rows per page:")
        rows_lbl.setObjectName("MutedLabel")
        pag_row.addWidget(rows_lbl)

        self.page_size_combo = QComboBox()
        for sz in (10, 25, 50, 100, 250):
            self.page_size_combo.addItem(str(sz), sz)
        self.page_size_combo.setCurrentText("25")
        self.page_size_combo.currentIndexChanged.connect(self._on_page_size_changed)
        pag_row.addWidget(self.page_size_combo)

        self.range_label = QLabel("0 - 0 of 0")
        self.range_label.setObjectName("MutedLabel")
        pag_row.addWidget(self.range_label)
        pag_row.addStretch()

        self.first_btn = QPushButton("«")
        self.first_btn.setObjectName("SmallBtn")
        self.first_btn.clicked.connect(lambda: self.go_to_page(1))
        pag_row.addWidget(self.first_btn)

        self.prev_btn = QPushButton("‹")
        self.prev_btn.setObjectName("SmallBtn")
        self.prev_btn.clicked.connect(lambda: self.go_to_page(self.current_page - 1))
        pag_row.addWidget(self.prev_btn)

        self.page_spin = QSpinBox()
        self.page_spin.setMinimum(1)
        self.page_spin.setMaximum(1)
        self.page_spin.setFixedWidth(72)
        self.page_spin.editingFinished.connect(lambda: self.go_to_page(self.page_spin.value()))
        pag_row.addWidget(self.page_spin)

        self.total_pages_label = QLabel("/ 1")
        self.total_pages_label.setObjectName("MutedLabel")
        pag_row.addWidget(self.total_pages_label)

        self.next_btn = QPushButton("›")
        self.next_btn.setObjectName("SmallBtn")
        self.next_btn.clicked.connect(lambda: self.go_to_page(self.current_page + 1))
        pag_row.addWidget(self.next_btn)

        self.last_btn = QPushButton("»")
        self.last_btn.setObjectName("SmallBtn")
        self.last_btn.clicked.connect(lambda: self.go_to_page(self.total_pages))
        pag_row.addWidget(self.last_btn)

        left_layout.addLayout(pag_row)
        self.splitter.addWidget(left_pane)

        # Right pane: Resizable Side Drawer (hidden until Add/Edit)
        self.side_drawer = SideDrawerWidget(self.api)
        self.side_drawer.saved.connect(self._on_drawer_saved)
        self.side_drawer.deleted.connect(self._on_drawer_deleted)
        self.side_drawer.closed.connect(self.close_drawer)
        self.side_drawer.presetWidthRequested.connect(self._set_drawer_ratio)
        self.side_drawer.setVisible(False)
        self.splitter.addWidget(self.side_drawer)

        tab_layout.addWidget(self.splitter, 1)
        return tab

    def _build_pivot_tab(self) -> QWidget:
        tab = QWidget()
        layout = QVBoxLayout(tab)
        layout.setContentsMargins(0, 8, 0, 0)
        layout.setSpacing(12)

        top_bar = QFrame()
        top_bar.setObjectName("PanelCard")
        tl = QHBoxLayout(top_bar)
        tl.setContentsMargins(16, 12, 16, 12)

        info_col = QVBoxLayout()
        p_title = QLabel("Consolidated Category Pivot Analysis")
        p_title.setObjectName("SectionHeading")
        self.pivot_subtitle = QLabel("Click 'Consolidate by Category' to aggregate filtered records before exporting.")
        self.pivot_subtitle.setObjectName("MutedLabel")
        info_col.addWidget(p_title)
        info_col.addWidget(self.pivot_subtitle)
        tl.addLayout(info_col)
        tl.addStretch()

        back_btn = QPushButton("Back to Ledger Grid")
        back_btn.clicked.connect(lambda: self.tabs.setCurrentIndex(0))
        tl.addWidget(back_btn)

        recalc_btn = QPushButton("Refresh Pivot")
        recalc_btn.clicked.connect(self.load_pivot_data)
        tl.addWidget(recalc_btn)

        self.export_pivot_csv_btn = QPushButton("Export Pivoted Data to CSV")
        self.export_pivot_csv_btn.setObjectName("PrimaryBtn")
        self.export_pivot_csv_btn.clicked.connect(self._handle_export_pivot_csv)
        tl.addWidget(self.export_pivot_csv_btn)

        layout.addWidget(top_bar)

        # Category Consolidation Grid
        self.pivot_table = QTableWidget(0, 7)
        self.pivot_table.setHorizontalHeaderLabels(
            ["Category", "Transactions", "Total Amount", "Average", "Min", "Max", "Share %"]
        )
        self.pivot_table.setAlternatingRowColors(True)
        self.pivot_table.setEditTriggers(QAbstractItemView.EditTrigger.NoEditTriggers)
        self.pivot_table.verticalHeader().setVisible(False)
        self.pivot_table.verticalHeader().setDefaultSectionSize(40)
        phdr = self.pivot_table.horizontalHeader()
        phdr.setSectionResizeMode(0, QHeaderView.ResizeMode.Stretch)
        for col in range(1, 7):
            phdr.setSectionResizeMode(col, QHeaderView.ResizeMode.ResizeToContents)
        layout.addWidget(self.pivot_table, 2)

        # Category x Card Cross-Tab Matrix Preview
        matrix_lbl = QLabel("Category × Card Used Cross-Tab Breakdown")
        matrix_lbl.setObjectName("MutedLabel")
        layout.addWidget(matrix_lbl)

        self.matrix_table = QTableWidget(0, 2)
        self.matrix_table.setAlternatingRowColors(True)
        self.matrix_table.setEditTriggers(QAbstractItemView.EditTrigger.NoEditTriggers)
        self.matrix_table.verticalHeader().setVisible(False)
        self.matrix_table.verticalHeader().setDefaultSectionSize(36)
        layout.addWidget(self.matrix_table, 1)

        return tab

    # --- Helpers & Filter State ---

    def _active_filters(self) -> dict[str, Any]:
        return {
            "search": self.search_input.text().strip() or None,
            "category": self.cat_filter.currentData() or None,
            "card_used": self.card_filter.currentData() or None,
            "start_date": (
                self.start_date_input.date().toString("yyyy-MM-dd")
                if self.date_range_check.isChecked()
                else None
            ),
            "end_date": (
                self.end_date_input.date().toString("yyyy-MM-dd")
                if self.date_range_check.isChecked()
                else None
            ),
        }

    def _toggle_date_inputs(self) -> None:
        enabled = self.date_range_check.isChecked()
        self.start_date_input.setEnabled(enabled)
        self.end_date_input.setEnabled(enabled)
        self._apply_filters()

    def _apply_filters(self) -> None:
        self.current_page = 1
        self.load_grid_page()

    def _reset_filters(self) -> None:
        self.search_input.clear()
        self.cat_filter.setCurrentIndex(0)
        self.card_filter.setCurrentIndex(0)
        self.date_range_check.setChecked(False)
        self.current_page = 1
        self.load_grid_page()

    def _reconnect_server(self) -> None:
        self.api.set_base_url(self.server_url_input.text())
        self.refresh_all(show_errors=True)

    # --- Mid-Tier Data Loading ---

    def refresh_all(self, show_errors: bool = True) -> None:
        try:
            self.api.health()
            self.status_badge.setText("Mid-Tier Connected")
            self.status_badge.setObjectName("StatusOk")
            self.status_badge.style().polish(self.status_badge)

            stats = self.api.stats()
            categories = self.api.get_categories()
            cards = list(dict.fromkeys([*self.api.get_cards(), *stats.get("card_options", [])]))

            self._populate_filter_dropdowns(categories, cards)
            self.side_drawer.set_dropdown_options(categories, cards)

            self.kpi_total_records[1].setText(f"{stats.get('total_entries', 0):,}")
            self.kpi_avg_spend[1].setText(fmt_money(stats.get("avg_amount", 0.0)))
            self.kpi_linked_proofs[1].setText(f"{stats.get('linked_entries', 0):,}")

            self.load_grid_page(show_errors=show_errors)
        except MidTierError as exc:
            self.status_badge.setText("Mid-Tier Offline")
            self.status_badge.setObjectName("StatusErr")
            self.status_badge.style().polish(self.status_badge)
            if show_errors:
                QMessageBox.critical(self, "Mid-Tier Connection Error", str(exc))

    def _populate_filter_dropdowns(self, categories: list[str], cards: list[str]) -> None:
        prev_cat = self.cat_filter.currentData()
        self.cat_filter.blockSignals(True)
        self.cat_filter.clear()
        self.cat_filter.addItem("All Categories", "")
        for c in categories:
            self.cat_filter.addItem(c, c)
        if prev_cat:
            idx = self.cat_filter.findData(prev_cat)
            if idx >= 0:
                self.cat_filter.setCurrentIndex(idx)
        self.cat_filter.blockSignals(False)

        prev_card = self.card_filter.currentData()
        self.card_filter.blockSignals(True)
        self.card_filter.clear()
        self.card_filter.addItem("All Cards", "")
        for c in cards:
            self.card_filter.addItem(c, c)
        if prev_card:
            idx = self.card_filter.findData(prev_card)
            if idx >= 0:
                self.card_filter.setCurrentIndex(idx)
        self.card_filter.blockSignals(False)

    def load_grid_page(self, show_errors: bool = True) -> None:
        filters = self._active_filters()
        try:
            res = self.api.query_records(
                page=self.current_page,
                page_size=self.page_size,
                sort_by=self.sort_by,
                sort_dir=self.sort_dir,
                **filters,
            )
        except MidTierError as exc:
            if show_errors:
                QMessageBox.warning(self, "Query Error", str(exc))
            return

        self.current_records = res.get("items", [])
        self.total_count = int(res.get("total_count", 0))
        self.current_page = int(res.get("page", 1))
        self.total_pages = int(res.get("total_pages", 1))
        filtered_amount = float(res.get("filtered_amount", 0.0))

        self.kpi_filtered_spend[1].setText(fmt_money(filtered_amount))
        self.grid_summary_label.setText(
            f"Tax Records ({self.total_count:,} matching · {fmt_money(filtered_amount)})"
        )

        self._render_table_rows(self.current_records)
        self._update_pagination_controls()

    def _render_table_rows(self, rows: list[dict[str, Any]]) -> None:
        self.table.setRowCount(len(rows))
        for r_idx, rec in enumerate(rows):
            id_item = QTableWidgetItem(f"#{rec['item_id']}")
            id_item.setForeground(Qt.GlobalColor.white)
            self.table.setItem(r_idx, 0, id_item)
            self.table.setItem(r_idx, 1, QTableWidgetItem(str(rec.get("purchase_date", ""))))
            self.table.setItem(r_idx, 2, QTableWidgetItem(str(rec.get("description", ""))))
            self.table.setItem(r_idx, 3, QTableWidgetItem(str(rec.get("category", ""))))

            amt_item = QTableWidgetItem(fmt_money(rec.get("amount", 0.0)))
            amt_item.setTextAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)
            self.table.setItem(r_idx, 4, amt_item)

            self.table.setItem(r_idx, 5, QTableWidgetItem(str(rec.get("card_used", "") or "-")))

            links = []
            if rec.get("url"):
                links.append("URL")
            if rec.get("pdf_image"):
                links.append("File")
            self.table.setItem(r_idx, 6, QTableWidgetItem(" · ".join(links) if links else "-"))

            action_wrap = QWidget()
            al = QHBoxLayout(action_wrap)
            al.setContentsMargins(4, 2, 4, 2)
            al.setSpacing(6)

            edit_btn = QPushButton("Edit")
            edit_btn.setObjectName("SmallBtn")
            edit_btn.clicked.connect(lambda _=False, row=rec: self.open_edit_drawer(row))
            al.addWidget(edit_btn)

            del_btn = QPushButton("Del")
            del_btn.setObjectName("DangerBtn")
            del_btn.setStyleSheet("padding: 4px 8px; font-size: 8.5pt;")
            del_btn.clicked.connect(lambda _=False, rid=int(rec["item_id"]): self._delete_row(rid))
            al.addWidget(del_btn)
            self.table.setCellWidget(r_idx, 7, action_wrap)

    def _update_pagination_controls(self) -> None:
        start = 0 if self.total_count == 0 else (self.current_page - 1) * self.page_size + 1
        end = min(self.current_page * self.page_size, self.total_count)
        self.range_label.setText(f"{start:,} - {end:,} of {self.total_count:,}")

        self.page_spin.blockSignals(True)
        self.page_spin.setMaximum(max(1, self.total_pages))
        self.page_spin.setValue(self.current_page)
        self.page_spin.blockSignals(False)
        self.total_pages_label.setText(f"/ {self.total_pages:,}")

        self.first_btn.setEnabled(self.current_page > 1)
        self.prev_btn.setEnabled(self.current_page > 1)
        self.next_btn.setEnabled(self.current_page < self.total_pages)
        self.last_btn.setEnabled(self.current_page < self.total_pages)

    def _on_header_clicked(self, logical_idx: int) -> None:
        if logical_idx >= len(SORT_COLUMN_KEYS):
            return
        col_key = SORT_COLUMN_KEYS[logical_idx]
        if self.sort_by == col_key:
            self.sort_dir = "asc" if self.sort_dir == "desc" else "desc"
        else:
            self.sort_by = col_key
            self.sort_dir = "desc" if col_key in ("item_id", "purchase_date", "amount") else "asc"
        self.current_page = 1
        self.load_grid_page()

    def _on_row_double_clicked(self, row: int, _col: int) -> None:
        if 0 <= row < len(self.current_records):
            self.open_edit_drawer(self.current_records[row])

    def _on_page_size_changed(self) -> None:
        self.page_size = int(self.page_size_combo.currentData() or 25)
        self.current_page = 1
        self.load_grid_page()

    def go_to_page(self, page: int) -> None:
        clamped = max(1, min(int(page), self.total_pages))
        if clamped != self.current_page:
            self.current_page = clamped
            self.load_grid_page()

    # --- Resizable Side Drawer Actions ---

    def _set_drawer_ratio(self, drawer_ratio: float) -> None:
        total_w = max(self.splitter.width(), self.width() - 40, 900)
        drawer_w = max(340, int(total_w * drawer_ratio))
        grid_w = max(320, total_w - drawer_w)
        self.splitter.setSizes([grid_w, drawer_w])

    def open_add_drawer(self) -> None:
        self.tabs.setCurrentIndex(0)
        self.side_drawer.open_for_create()
        self.side_drawer.setVisible(True)
        self._set_drawer_ratio(0.42)

    def open_edit_drawer(self, record: dict[str, Any]) -> None:
        self.tabs.setCurrentIndex(0)
        self.side_drawer.open_for_edit(record)
        self.side_drawer.setVisible(True)
        self._set_drawer_ratio(0.46)

    def close_drawer(self) -> None:
        self.side_drawer.setVisible(False)

    def _on_drawer_saved(self, _item: dict[str, Any]) -> None:
        self.close_drawer()
        self.refresh_all(show_errors=True)

    def _on_drawer_deleted(self, _item_id: int) -> None:
        self.close_drawer()
        self.refresh_all(show_errors=True)

    def _delete_row(self, item_id: int) -> None:
        reply = QMessageBox.question(
            self,
            "Confirm Delete",
            f"Delete record #{item_id} from Mid-Tier database?",
            QMessageBox.StandardButton.Yes | QMessageBox.StandardButton.No,
        )
        if reply != QMessageBox.StandardButton.Yes:
            return
        try:
            self.api.delete_record(item_id)
            if self.side_drawer.isVisible() and self.side_drawer.editing_id == item_id:
                self.close_drawer()
            self.refresh_all(show_errors=True)
        except MidTierError as exc:
            QMessageBox.critical(self, "Delete Error", str(exc))

    # --- CSV Import ---

    def _handle_import_csv(self) -> None:
        path_str, _ = QFileDialog.getOpenFileName(
            self,
            "Select CSV File to Import",
            "",
            "CSV Files (*.csv);;All Files (*)",
        )
        if not path_str:
            return
        try:
            result = self.api.import_csv(Path(path_str))
            msg = (
                f"Imported {result['imported_count']:,} rows into Mid-Tier SQLite."
                f"\nSkipped: {result['skipped_count']:,}"
            )
            if result.get("errors"):
                msg += "\n\nNotes:\n" + "\n".join(result["errors"][:5])
            QMessageBox.information(self, "CSV Import Complete", msg)
            self.refresh_all(show_errors=True)
        except MidTierError as exc:
            QMessageBox.critical(self, "CSV Import Failed", str(exc))

    # --- Consolidate by Category (Pivot) & Export Pivot CSV ---

    def open_category_pivot(self) -> None:
        self.tabs.setCurrentIndex(1)
        self.load_pivot_data()

    def load_pivot_data(self) -> dict[str, Any] | None:
        filters = self._active_filters()
        try:
            pivot = self.api.consolidate_by_category(**filters)
        except MidTierError as exc:
            QMessageBox.critical(self, "Pivot Consolidation Error", str(exc))
            return None

        self.last_pivot = pivot
        kpis = pivot["kpis"]
        self.pivot_subtitle.setText(
            f"{kpis['category_count']} categories · {kpis['total_transactions']:,} transactions · "
            f"Grand Total {fmt_money(kpis['grand_total'])}"
        )

        # Render Category Pivot Table
        cats = pivot["categories"]
        self.pivot_table.setRowCount(len(cats) + (1 if cats else 0))
        for idx, row in enumerate(cats):
            self.pivot_table.setItem(idx, 0, QTableWidgetItem(row["category"]))
            values = [
                f"{row['transaction_count']:,}",
                fmt_money(row["total_amount"]),
                fmt_money(row["avg_amount"]),
                fmt_money(row["min_amount"]),
                fmt_money(row["max_amount"]),
                f"{row['share_pct']:.2f}%",
            ]
            for c_idx, val in enumerate(values, start=1):
                item = QTableWidgetItem(val)
                item.setTextAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)
                self.pivot_table.setItem(idx, c_idx, item)

        if cats:
            tot_idx = len(cats)
            gt_label = QTableWidgetItem("GRAND TOTAL")
            gt_label.setForeground(Qt.GlobalColor.white)
            self.pivot_table.setItem(tot_idx, 0, gt_label)
            tot_vals = [
                f"{kpis['total_transactions']:,}",
                fmt_money(kpis["grand_total"]),
                fmt_money(kpis["avg_amount"]),
                fmt_money(kpis["min_amount"]),
                fmt_money(kpis["max_amount"]),
                "100.00%",
            ]
            for c_idx, val in enumerate(tot_vals, start=1):
                item = QTableWidgetItem(val)
                item.setTextAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)
                self.pivot_table.setItem(tot_idx, c_idx, item)

        # Render Category x Card Matrix
        matrix = pivot["matrix"]
        cards = matrix["cards"]
        headers = ["Category", *cards, "Row Total"]
        self.matrix_table.setColumnCount(len(headers))
        self.matrix_table.setHorizontalHeaderLabels(headers)
        self.matrix_table.setRowCount(len(matrix["rows"]))
        for r_idx, mrow in enumerate(matrix["rows"]):
            self.matrix_table.setItem(r_idx, 0, QTableWidgetItem(mrow["category"]))
            for c_idx, card in enumerate(cards, start=1):
                val = mrow["cells"].get(card, 0.0)
                cell = QTableWidgetItem(fmt_money(val) if val > 0 else "-")
                cell.setTextAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)
                self.matrix_table.setItem(r_idx, c_idx, cell)
            rt = QTableWidgetItem(fmt_money(mrow["row_total"]))
            rt.setTextAlignment(Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignVCenter)
            self.matrix_table.setItem(r_idx, len(cards) + 1, rt)

        mhdr = self.matrix_table.horizontalHeader()
        mhdr.setSectionResizeMode(0, QHeaderView.ResizeMode.Stretch)
        for col in range(1, len(headers)):
            mhdr.setSectionResizeMode(col, QHeaderView.ResizeMode.ResizeToContents)

        return pivot

    def _handle_export_pivot_csv(self) -> None:
        path_str, _ = QFileDialog.getSaveFileName(
            self,
            "Export Consolidated Category Pivot to CSV",
            "FintechDataLLC_Category_Pivot.csv",
            "CSV Files (*.csv)",
        )
        if not path_str:
            return
        try:
            csv_bytes = self.api.export_pivot_csv_bytes(**self._active_filters())
            Path(path_str).write_bytes(csv_bytes)
            QMessageBox.information(
                self,
                "Pivot Exported",
                f"Saved consolidated Category Pivot CSV to:\n{path_str}",
            )
        except (MidTierError, OSError) as exc:
            QMessageBox.critical(self, "Export Error", str(exc))

    def _handle_export_ledger_csv(self) -> None:
        path_str, _ = QFileDialog.getSaveFileName(
            self,
            "Export Filtered Ledger to CSV",
            "FintechDataLLC_Tax_Ledger.csv",
            "CSV Files (*.csv)",
        )
        if not path_str:
            return
        try:
            csv_bytes = self.api.export_ledger_csv_bytes(**self._active_filters())
            Path(path_str).write_bytes(csv_bytes)
            QMessageBox.information(self, "Ledger Exported", f"Saved Ledger CSV to:\n{path_str}")
        except (MidTierError, OSError) as exc:
            QMessageBox.critical(self, "Export Error", str(exc))
