"""Blue & minimal-Orange executive Qt stylesheet for the FintechDataLLC Windows Thick Client."""

BLUE_ORANGE_QSS = """
QMainWindow, QWidget {
    background-color: #0A101D;
    color: #F1F5F9;
    font-family: "Segoe UI", "IBM Plex Sans", Arial, sans-serif;
    font-size: 10.5pt;
}

QFrame#HeaderBar {
    background-color: #0F1A2E;
    border-bottom: 2px solid #EA580C;
}

QLabel#BrandTitle {
    font-size: 14pt;
    font-weight: 700;
    color: #F8FAFC;
}

QLabel#BrandSubtitle {
    font-size: 9pt;
    color: #FB923C;
    font-weight: 600;
}

QLabel#SectionHeading {
    font-size: 12.5pt;
    font-weight: 700;
    color: #FDBA74;
}

QLabel#MutedLabel {
    color: #94A3B8;
    font-size: 9.5pt;
}

QLabel#StatusOk {
    color: #34D399;
    font-weight: 600;
    padding: 4px 10px;
    border: 1px solid #065F46;
    border-radius: 12px;
    background-color: #09251E;
}

QLabel#StatusErr {
    color: #FDA4AF;
    font-weight: 600;
    padding: 4px 10px;
    border: 1px solid #881337;
    border-radius: 12px;
    background-color: #2A0F18;
}

QFrame#KpiCard {
    background-color: #101B30;
    border: 1px solid #1E3458;
    border-radius: 10px;
}

QFrame#KpiCard:hover {
    border: 1px solid #3B82F6;
}

QLabel#KpiTitle {
    color: #93C5FD;
    font-size: 9pt;
}

QLabel#KpiValue {
    color: #F8FAFC;
    font-size: 15pt;
    font-weight: 700;
}

QFrame#PanelCard, QWidget#SideDrawer {
    background-color: #101B30;
    border: 1px solid #1E3458;
    border-radius: 10px;
}

QWidget#SideDrawer {
    border-left: 2px solid #2563EB;
}

QPushButton {
    background-color: #162542;
    color: #F1F5F9;
    border: 1px solid #284575;
    border-radius: 7px;
    padding: 8px 15px;
    font-weight: 600;
}

QPushButton:hover {
    background-color: #1E355E;
    border-color: #60A5FA;
}

QPushButton:pressed {
    background-color: #1D4ED8;
}

QPushButton:disabled {
    color: #475569;
    background-color: #0E1729;
    border-color: #1B2B47;
}

QPushButton#PrimaryBtn {
    background-color: #2563EB;
    color: #FFFFFF;
    border: 1px solid #60A5FA;
}

QPushButton#PrimaryBtn:hover {
    background-color: #3B82F6;
    border-color: #93C5FD;
}

QPushButton#PivotBtn {
    background-color: #1E3A8A;
    color: #F8FAFC;
    border: 1px solid #3B82F6;
}

QPushButton#PivotBtn:hover {
    background-color: #2563EB;
    border-color: #93C5FD;
}

QPushButton#DangerBtn {
    background-color: #33131E;
    color: #FDA4AF;
    border: 1px solid #881337;
}

QPushButton#DangerBtn:hover {
    background-color: #E11D48;
    color: #FFFFFF;
    border-color: #FB7185;
}

QPushButton#SmallBtn {
    padding: 5px 10px;
    font-size: 9pt;
}

QLineEdit, QComboBox, QDateEdit, QDoubleSpinBox, QSpinBox, QPlainTextEdit {
    background-color: #0D1729;
    color: #F8FAFC;
    border: 1px solid #233C66;
    border-radius: 7px;
    padding: 7px 10px;
    selection-background-color: #2563EB;
}

QLineEdit:hover, QComboBox:hover, QDateEdit:hover, QDoubleSpinBox:hover, QSpinBox:hover, QPlainTextEdit:hover {
    border-color: #3B82F6;
}

QLineEdit:focus, QComboBox:focus, QDateEdit:focus, QDoubleSpinBox:focus, QSpinBox:focus, QPlainTextEdit:focus {
    border-color: #60A5FA;
    background-color: #13223D;
}

QComboBox QAbstractItemView {
    background-color: #101B30;
    color: #F8FAFC;
    border: 1px solid #3B82F6;
    selection-background-color: #2563EB;
    selection-color: #FFFFFF;
}

QTabWidget::pane {
    border: none;
    background-color: transparent;
}

QTabBar::tab {
    background-color: #0E182B;
    color: #94A3B8;
    border: 1px solid #1E3458;
    border-radius: 7px;
    padding: 9px 18px;
    margin-right: 8px;
    font-weight: 600;
}

QTabBar::tab:selected {
    background-color: #162C52;
    color: #FFFFFF;
    border: 1px solid #3B82F6;
    border-top: 2px solid #F97316;
}

QTabBar::tab:hover:!selected {
    color: #F8FAFC;
    border-color: #3B82F6;
}

QTableWidget {
    background-color: #101B30;
    alternate-background-color: #14223B;
    gridline-color: #1E3458;
    border: 1px solid #1E3458;
    border-radius: 8px;
    selection-background-color: #1E40AF;
    selection-color: #FFFFFF;
}

QTableWidget::item {
    padding: 8px 10px;
}

QHeaderView::section {
    background-color: #132340;
    color: #FDBA74;
    border: none;
    border-bottom: 2px solid #EA580C;
    border-right: 1px solid #1E3458;
    padding: 10px 10px;
    font-weight: 700;
    font-size: 9.5pt;
}

QHeaderView::section:hover {
    background-color: #1B3158;
    color: #FED7AA;
}

QSplitter::handle {
    background-color: #1E3458;
    width: 6px;
    border-radius: 3px;
}

QSplitter::handle:hover {
    background-color: #3B82F6;
}

QScrollBar:vertical {
    background: #0B1324;
    width: 10px;
    border-radius: 5px;
}

QScrollBar::handle:vertical {
    background: #284575;
    min-height: 28px;
    border-radius: 5px;
}

QScrollBar::handle:vertical:hover {
    background: #3B82F6;
}

QScrollBar:horizontal {
    background: #0B1324;
    height: 10px;
    border-radius: 5px;
}

QScrollBar::handle:horizontal {
    background: #284575;
    min-width: 28px;
    border-radius: 5px;
}

QScrollBar::handle:horizontal:hover {
    background: #3B82F6;
}

QScrollBar::add-line, QScrollBar::sub-line {
    width: 0;
    height: 0;
}

QCheckBox {
    spacing: 8px;
    color: #CBD5E1;
}
"""

# Backwards-compatible alias
PURPLE_BLACK_QSS = BLUE_ORANGE_QSS
