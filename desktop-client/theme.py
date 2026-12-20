"""Purple & Black executive Qt stylesheet for the FintechDataLLC Windows Thick Client."""

PURPLE_BLACK_QSS = """
QMainWindow, QWidget {
    background-color: #09080D;
    color: #F6F4FF;
    font-family: "Segoe UI", "IBM Plex Sans", Arial, sans-serif;
    font-size: 10.5pt;
}

QFrame#HeaderBar {
    background-color: #12101B;
    border-bottom: 1px solid #2D2644;
}

QLabel#BrandTitle {
    font-size: 14pt;
    font-weight: 700;
    color: #F6F4FF;
}

QLabel#BrandSubtitle {
    font-size: 9pt;
    color: #B887FF;
    font-weight: 600;
}

QLabel#SectionHeading {
    font-size: 12.5pt;
    font-weight: 700;
    color: #F6F4FF;
}

QLabel#MutedLabel {
    color: #ABA4CA;
    font-size: 9.5pt;
}

QLabel#StatusOk {
    color: #2ED573;
    font-weight: 600;
    padding: 4px 10px;
    border: 1px solid #1E563B;
    border-radius: 12px;
    background-color: #0E231B;
}

QLabel#StatusErr {
    color: #FF859B;
    font-weight: 600;
    padding: 4px 10px;
    border: 1px solid #6B2130;
    border-radius: 12px;
    background-color: #2A1018;
}

QFrame#KpiCard {
    background-color: #12101B;
    border: 1px solid #2D2644;
    border-radius: 10px;
}

QFrame#KpiCard:hover {
    border: 1px solid #6C4EC9;
}

QLabel#KpiTitle {
    color: #ABA4CA;
    font-size: 9pt;
}

QLabel#KpiValue {
    color: #F6F4FF;
    font-size: 15pt;
    font-weight: 700;
}

QFrame#PanelCard, QWidget#SideDrawer {
    background-color: #12101B;
    border: 1px solid #2D2644;
    border-radius: 10px;
}

QWidget#SideDrawer {
    border-left: 2px solid #534385;
}

QPushButton {
    background-color: #1B1729;
    color: #F6F4FF;
    border: 1px solid #352D52;
    border-radius: 7px;
    padding: 8px 15px;
    font-weight: 600;
}

QPushButton:hover {
    background-color: #26203B;
    border-color: #B887FF;
}

QPushButton:pressed {
    background-color: #312752;
}

QPushButton:disabled {
    color: #5D5675;
    background-color: #13101D;
    border-color: #211C33;
}

QPushButton#PrimaryBtn {
    background-color: #8B46FF;
    color: #FFFFFF;
    border: 1px solid #B887FF;
}

QPushButton#PrimaryBtn:hover {
    background-color: #A163FF;
    border-color: #E056FD;
}

QPushButton#PivotBtn {
    background-color: #361B66;
    color: #F6F4FF;
    border: 1px solid #9B5CFF;
}

QPushButton#PivotBtn:hover {
    background-color: #522999;
    border-color: #E056FD;
}

QPushButton#DangerBtn {
    background-color: #33131E;
    color: #FF859B;
    border: 1px solid #7A2337;
}

QPushButton#DangerBtn:hover {
    background-color: #D93855;
    color: #FFFFFF;
    border-color: #FF4D6D;
}

QPushButton#SmallBtn {
    padding: 5px 10px;
    font-size: 9pt;
}

QLineEdit, QComboBox, QDateEdit, QDoubleSpinBox, QSpinBox, QPlainTextEdit {
    background-color: #161324;
    color: #F6F4FF;
    border: 1px solid #31294A;
    border-radius: 7px;
    padding: 7px 10px;
    selection-background-color: #9B5CFF;
}

QLineEdit:hover, QComboBox:hover, QDateEdit:hover, QDoubleSpinBox:hover, QSpinBox:hover, QPlainTextEdit:hover {
    border-color: #5F4C94;
}

QLineEdit:focus, QComboBox:focus, QDateEdit:focus, QDoubleSpinBox:focus, QSpinBox:focus, QPlainTextEdit:focus {
    border-color: #B887FF;
    background-color: #1C182E;
}

QComboBox QAbstractItemView {
    background-color: #181428;
    color: #F6F4FF;
    border: 1px solid #534385;
    selection-background-color: #8B46FF;
    selection-color: #FFFFFF;
}

QTabWidget::pane {
    border: none;
    background-color: transparent;
}

QTabBar::tab {
    background-color: #141120;
    color: #ABA4CA;
    border: 1px solid #2D2644;
    border-radius: 7px;
    padding: 9px 18px;
    margin-right: 8px;
    font-weight: 600;
}

QTabBar::tab:selected {
    background-color: #2B1D4E;
    color: #FFFFFF;
    border-color: #B887FF;
}

QTabBar::tab:hover:!selected {
    color: #F6F4FF;
    border-color: #534385;
}

QTableWidget {
    background-color: #12101B;
    alternate-background-color: #161322;
    gridline-color: #26203B;
    border: 1px solid #2D2644;
    border-radius: 8px;
    selection-background-color: #32215C;
    selection-color: #FFFFFF;
}

QTableWidget::item {
    padding: 8px 10px;
}

QHeaderView::section {
    background-color: #181428;
    color: #C7BFE6;
    border: none;
    border-bottom: 1px solid #352D52;
    border-right: 1px solid #241E38;
    padding: 10px 10px;
    font-weight: 700;
    font-size: 9.5pt;
}

QHeaderView::section:hover {
    background-color: #241D3D;
    color: #FFFFFF;
}

QSplitter::handle {
    background-color: #2D2644;
    width: 6px;
    border-radius: 3px;
}

QSplitter::handle:hover {
    background-color: #9B5CFF;
}

QScrollBar:vertical {
    background: #0D0B14;
    width: 10px;
    border-radius: 5px;
}

QScrollBar::handle:vertical {
    background: #3D3163;
    min-height: 28px;
    border-radius: 5px;
}

QScrollBar::handle:vertical:hover {
    background: #9B5CFF;
}

QScrollBar:horizontal {
    background: #0D0B14;
    height: 10px;
    border-radius: 5px;
}

QScrollBar::handle:horizontal {
    background: #3D3163;
    min-width: 28px;
    border-radius: 5px;
}

QScrollBar::handle:horizontal:hover {
    background: #9B5CFF;
}

QScrollBar::add-line, QScrollBar::sub-line {
    width: 0;
    height: 0;
}

QCheckBox {
    spacing: 8px;
    color: #D5CEF0;
}
"""
