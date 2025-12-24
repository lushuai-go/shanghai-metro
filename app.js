// 上海地铁线路图 - 主应用逻辑
// Shanghai Metro Map Application

class ShanghaiMetroApp {
    constructor() {
        this.svg = document.getElementById('metroMap');
        this.linesFilter = document.getElementById('linesFilter');
        this.searchInput = document.getElementById('searchInput');
        this.searchResults = document.getElementById('searchResults');
        this.detailPanel = document.getElementById('detailPanel');
        this.detailContent = document.getElementById('detailContent');
        this.statsGrid = document.getElementById('statsGrid');
        this.mapWrapper = document.getElementById('mapWrapper');

        this.activeLines = new Set();
        this.stationElements = new Map();
        this.lineElements = new Map();
        this.currentZoom = 1;
        this.currentPan = { x: 0, y: 0 };
        this.isDragging = false;
        this.startDrag = { x: 0, y: 0 };

        this.init();
    }

    init() {
        this.setupActiveLines();
        this.renderLinesFilter();
        this.renderStats();
        this.renderMap();
        this.setupEventListeners();
        this.setupMapControls();
    }

    // 初始化激活的线路（默认全选）
    setupActiveLines() {
        Object.keys(SHANGHAI_METRO_DATA.lines).forEach(line => {
            this.activeLines.add(line);
        });
    }

    // 渲染线路筛选器
    renderLinesFilter() {
        this.linesFilter.innerHTML = '';

        Object.entries(SHANGHAI_METRO_DATA.lines).forEach(([lineId, lineInfo]) => {
            const lineItem = document.createElement('div');
            lineItem.className = 'line-item';
            lineItem.dataset.line = lineId;

            const isActive = this.activeLines.has(lineId);
            if (isActive) {
                lineItem.classList.add('active');
            }

            const lineStations = SHANGHAI_METRO_DATA.stations.filter(s =>
                s.lines.includes(lineId)
            ).length;

            lineItem.innerHTML = `
                <div class="line-color" style="background-color: ${lineInfo.color}">
                    ${lineId}
                </div>
                <div class="line-info">
                    <div class="line-name">${lineInfo.name}</div>
                    <div class="line-count">${lineStations}个站点</div>
                </div>
                <input type="checkbox" class="line-checkbox"
                    ${isActive ? 'checked' : ''}
                    data-line="${lineId}">
            `;

            this.linesFilter.appendChild(lineItem);
        });
    }

    // 渲染统计信息
    renderStats() {
        const totalLines = Object.keys(SHANGHAI_METRO_DATA.lines).length;
        const totalStations = SHANGHAI_METRO_DATA.stations.length;
        const transferStations = SHANGHAI_METRO_DATA.stations.filter(s =>
            s.lines.length > 1
        ).length;

        this.statsGrid.innerHTML = `
            <div class="stat-item">
                <div class="stat-value">${totalLines}</div>
                <div class="stat-label">运营线路</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">${totalStations}</div>
                <div class="stat-label">运营站点</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">${transferStations}</div>
                <div class="stat-label">换乘站</div>
            </div>
            <div class="stat-item">
                <div class="stat-value">20+</div>
                <div class="stat-label">覆盖区域</div>
            </div>
        `;
    }

    // 渲染地图
    renderMap() {
        this.svg.innerHTML = '';

        // 创建站点和线路
        this.renderConnections();
        this.renderStations();
    }

    // 渲染站点之间的连接线
    renderConnections() {
        // 创建临时数据结构来存储线路连接
        const lineConnections = new Map();

        // 初始化每条线路的连接数组
        Object.keys(SHANGHAI_METRO_DATA.lines).forEach(lineId => {
            lineConnections.set(lineId, []);
        });

        // 按线路收集站点
        SHANGHAI_METRO_DATA.stations.forEach(station => {
            station.lines.forEach(lineId => {
                if (!lineConnections.has(lineId)) {
                    lineConnections.set(lineId, []);
                }
                lineConnections.get(lineId).push(station);
            });
        });

        // 为每条线路绘制连接线
        lineConnections.forEach((stations, lineId) => {
            if (stations.length < 2) return;

            // 按x坐标排序
            stations.sort((a, b) => a.x - b.x);

            const lineColor = SHANGHAI_METRO_DATA.lines[lineId].color;
            const isActive = this.activeLines.has(lineId);

            for (let i = 0; i < stations.length - 1; i++) {
                const station1 = stations[i];
                const station2 = stations[i + 1];

                // 检查两个站点是否确实在同一条线路上
                if (station1.lines.includes(lineId) && station2.lines.includes(lineId)) {
                    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                    line.setAttribute('x1', station1.x);
                    line.setAttribute('y1', station1.y);
                    line.setAttribute('x2', station2.x);
                    line.setAttribute('y2', station2.y);
                    line.setAttribute('class', `metro-line ${isActive ? '' : 'dimmed'}`);
                    line.setAttribute('stroke', lineColor);
                    line.setAttribute('data-line', lineId);

                    this.svg.appendChild(line);
                }
            }
        });
    }

    // 渲染站点
    renderStations() {
        // 创建一个组用于放置站点标签（在站点下方）
        const labelsGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        labelsGroup.setAttribute('class', 'station-labels');
        this.svg.appendChild(labelsGroup);

        SHANGHAI_METRO_DATA.stations.forEach(station => {
            const stationGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g');
            stationGroup.setAttribute('class', 'station');
            stationGroup.setAttribute('data-station', station.id);
            stationGroup.setAttribute('transform', `translate(${station.x}, ${station.y})`);

            // 计算站点的活跃状态（至少有一条线路是活跃的）
            const isActive = station.lines.some(line => this.activeLines.has(line));
            if (!isActive) {
                stationGroup.classList.add('dimmed');
            }

            // 根据线路数量决定站点圆的大小
            const radius = station.lines.length > 1 ? 12 : 8;
            const lineColors = station.lines.map(line =>
                SHANGHAI_METRO_DATA.lines[line]?.color || '#999'
            );

            // 绘制多层圆圈（换乘站有多层）
            if (station.lines.length > 1) {
                // 外圈
                const outerCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                outerCircle.setAttribute('r', radius + 3);
                outerCircle.setAttribute('fill', lineColors[0]);
                stationGroup.appendChild(outerCircle);

                // 内圈
                const innerCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                innerCircle.setAttribute('r', radius);
                innerCircle.setAttribute('fill', '#fff');
                innerCircle.setAttribute('class', 'transfer-line');
                stationGroup.appendChild(innerCircle);

                // 中心点
                const centerCircle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                centerCircle.setAttribute('r', radius - 4);
                centerCircle.setAttribute('fill', lineColors[0]);
                stationGroup.appendChild(centerCircle);
            } else {
                // 单线站点
                const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                circle.setAttribute('r', radius);
                circle.setAttribute('fill', lineColors[0]);
                circle.setAttribute('class', 'main-line');
                stationGroup.appendChild(circle);
            }

            // 添加站名标签
            const text = document.createElementNS('http://www.w3.org/2000/svg', 'text');
            text.setAttribute('class', `station-label ${station.lines.length > 1 ? 'highlight' : ''}`);
            text.setAttribute('y', radius + 15);
            text.setAttribute('text-anchor', 'middle');
            text.textContent = station.id;

            if (!isActive) {
                text.classList.add('dimmed');
            }

            labelsGroup.appendChild(text.cloneNode(true));

            // 点击事件
            stationGroup.addEventListener('click', (e) => {
                e.stopPropagation();
                this.showStationDetail(station);
            });

            // 悬停提示
            stationGroup.addEventListener('mouseenter', (e) => {
                this.showTooltip(e, station.id);
            });

            stationGroup.addEventListener('mouseleave', () => {
                this.hideTooltip();
            });

            this.svg.appendChild(stationGroup);
            this.stationElements.set(station.id, stationGroup);
        });
    }

    // 设置事件监听器
    setupEventListeners() {
        // 线路筛选点击事件
        this.linesFilter.addEventListener('click', (e) => {
            const checkbox = e.target.closest('.line-checkbox');
            if (checkbox) {
                const lineId = checkbox.dataset.line;
                this.toggleLine(lineId);
            }

            const lineItem = e.target.closest('.line-item');
            if (lineItem) {
                const lineId = lineItem.dataset.line;
                this.toggleLine(lineId);
            }
        });

        // 全选按钮
        document.getElementById('selectAllBtn').addEventListener('click', () => {
            this.toggleAllLines();
        });

        // 搜索框
        this.searchInput.addEventListener('input', (e) => {
            this.handleSearch(e.target.value);
        });

        this.searchInput.addEventListener('blur', () => {
            setTimeout(() => {
                this.searchResults.style.display = 'none';
            }, 200);
        });

        this.searchInput.addEventListener('focus', () => {
            if (this.searchInput.value) {
                this.searchResults.style.display = 'block';
            }
        });

        // 关闭详情面板
        document.getElementById('closeDetailBtn').addEventListener('click', () => {
            this.hideStationDetail();
        });

        // 点击地图空白处关闭详情
        this.svg.addEventListener('click', () => {
            this.hideStationDetail();
        });
    }

    // 切换单条线路
    toggleLine(lineId) {
        if (this.activeLines.has(lineId)) {
            this.activeLines.delete(lineId);
        } else {
            this.activeLines.add(lineId);
        }

        this.updateVisualization();
        this.renderLinesFilter();
    }

    // 切换所有线路
    toggleAllLines() {
        if (this.activeLines.size === Object.keys(SHANGHAI_METRO_DATA.lines).length) {
            this.activeLines.clear();
        } else {
            Object.keys(SHANGHAI_METRO_DATA.lines).forEach(line => {
                this.activeLines.add(line);
            });
        }

        this.updateVisualization();
        this.renderLinesFilter();
    }

    // 更新可视化效果
    updateVisualization() {
        // 更新线路
        document.querySelectorAll('.metro-line').forEach(line => {
            const lineId = line.dataset.line;
            if (this.activeLines.has(lineId)) {
                line.classList.remove('dimmed');
            } else {
                line.classList.add('dimmed');
            }
        });

        // 更新站点
        SHANGHAI_METRO_DATA.stations.forEach(station => {
            const stationEl = this.stationElements.get(station.id);
            if (stationEl) {
                const isActive = station.lines.some(line => this.activeLines.has(line));
                if (isActive) {
                    stationEl.classList.remove('dimmed');
                } else {
                    stationEl.classList.add('dimmed');
                }
            }
        });

        // 更新标签
        document.querySelectorAll('.station-label').forEach(label => {
            label.classList.add('dimmed');
        });
    }

    // 处理搜索
    handleSearch(query) {
        if (!query.trim()) {
            this.searchResults.style.display = 'none';
            return;
        }

        const results = this.search(query);

        if (results.length === 0) {
            this.searchResults.innerHTML = `
                <div style="padding: 12px; color: #999; font-size: 14px; text-align: center;">
                    未找到相关站点
                </div>
            `;
        } else {
            this.searchResults.innerHTML = results.slice(0, 10).map(result => `
                <div class="search-result-item" data-station="${result.id}">
                    <span class="station-name">${result.id}</span>
                    <div class="line-badges">
                        ${result.lines.map(lineId => `
                            <span class="line-badge" style="background-color: ${SHANGHAI_METRO_DATA.lines[lineId]?.color}">
                                ${lineId}号线
                            </span>
                        `).join('')}
                    </div>
                </div>
            `).join('');

            // 添加点击事件
            this.searchResults.querySelectorAll('.search-result-item').forEach(item => {
                item.addEventListener('click', () => {
                    const stationId = item.dataset.station;
                    const station = SHANGHAI_METRO_DATA.stations.find(s => s.id === stationId);
                    if (station) {
                        this.showStationDetail(station);
                        this.searchInput.value = '';
                        this.searchResults.style.display = 'none';
                    }
                });
            });
        }

        this.searchResults.style.display = 'block';
    }

    // 搜索站点
    search(query) {
        const lowerQuery = query.toLowerCase();
        return SHANGHAI_METRO_DATA.stations.filter(station => {
            // 匹配站名
            if (station.id.toLowerCase().includes(lowerQuery)) {
                return true;
            }

            // 匹配线路号
            if (station.lines.some(lineId => lineId.includes(lowerQuery))) {
                return true;
            }

            // 匹配线路名
            return station.lines.some(lineId => {
                const lineName = SHANGHAI_METRO_DATA.lines[lineId]?.name || '';
                return lineName.toLowerCase().includes(lowerQuery);
            });
        });
    }

    // 显示站点详情
    showStationDetail(station) {
        const details = SHANGHAI_METRO_DATA.stationDetails[station.id] || {
            firstTrain: "05:30",
            lastTrain: "23:00",
            exits: ["1号口", "2号口", "3号口"],
            transfers: [`可换乘${station.lines.map(l => SHANGHAI_METRO_DATA.lines[l]?.name).join('、')}`]
        };

        this.detailContent.innerHTML = `
            <div class="station-detail">
                <div class="detail-header">
                    <h2>${station.id}</h2>
                    <p>${station.type === 'transfer' ? '换乘站' : '普通站'}</p>
                </div>

                <div class="detail-section">
                    <h4>
                        <svg viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/>
                        </svg>
                        所属线路
                    </h4>
                    <div class="lines-tags">
                        ${station.lines.map(lineId => `
                            <span class="line-tag" style="background-color: ${SHANGHAI_METRO_DATA.lines[lineId]?.color}">
                                ${SHANGHAI_METRO_DATA.lines[lineId]?.name}
                            </span>
                        `).join('')}
                    </div>
                </div>

                <div class="detail-section">
                    <h4>
                        <svg viewBox="0 0 24 24" fill="currentColor">
                            <path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/>
                        </svg>
                        首末班车时间
                    </h4>
                    <div class="time-info">
                        <div class="time-item">
                            <div class="time-label">首班车</div>
                            <div class="time-value">${details.firstTrain}</div>
                        </div>
                        <div class="time-item">
                            <div class="time-label">末班车</div>
                            <div class="time-value">${details.lastTrain}</div>
                        </div>
                    </div>
                </div>

                <div class="detail-section">
                    <h4>
                        <svg viewBox="0 0 24 24" fill="currentColor">
                            <path d="M18.92 6.01C18.72 5.42 18.16 5 17.5 5h-11c-.66 0-1.21.42-1.42 1.01L3 12v8c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-1h12v1c0 .55.45 1 1 1h1c.55 0 1-.45 1-1v-8l-2.08-5.99zM6.5 16c-.83 0-1.5-.67-1.5-1.5S5.67 13 6.5 13s1.5.67 1.5 1.5S7.33 16 6.5 16zm11 0c-.83 0-1.5-.67-1.5-1.5s.67-1.5 1.5-1.5 1.5.67 1.5 1.5-.67 1.5-1.5 1.5zM5 11l1.5-4.5h11L19 11H5z"/>
                        </svg>
                        出入口信息
                    </h4>
                    <div class="exits-list">
                        ${details.exits.map(exit => `
                            <span class="exit-item">${exit}</span>
                        `).join('')}
                    </div>
                </div>

                <div class="detail-section">
                    <h4>
                        <svg viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z"/>
                        </svg>
                        换乘说明
                    </h4>
                    <div class="transfer-info">
                        <p class="transfer-text">${details.transfers.join('，')}</p>
                    </div>
                </div>
            </div>
        `;

        this.detailPanel.classList.add('active');

        // 高亮该站点
        this.highlightStation(station);
    }

    // 隐藏站点详情
    hideStationDetail() {
        this.detailPanel.classList.remove('active');

        // 取消高亮
        this.stationElements.forEach(el => {
            el.style.transform = '';
        });
    }

    // 高亮站点
    highlightStation(station) {
        this.stationElements.forEach((el, id) => {
            if (id === station.id) {
                el.style.transform = 'scale(1.3)';
                el.style.transition = 'transform 0.3s ease';
            } else {
                el.style.transform = '';
            }
        });
    }

    // 显示提示框
    showTooltip(event, text) {
        let tooltip = document.querySelector('.tooltip');
        if (!tooltip) {
            tooltip = document.createElement('div');
            tooltip.className = 'tooltip';
            document.body.appendChild(tooltip);
        }

        tooltip.textContent = text;
        tooltip.style.left = event.pageX + 10 + 'px';
        tooltip.style.top = event.pageY + 10 + 'px';
        tooltip.classList.add('visible');
    }

    // 隐藏提示框
    hideTooltip() {
        const tooltip = document.querySelector('.tooltip');
        if (tooltip) {
            tooltip.classList.remove('visible');
        }
    }

    // 设置地图控制
    setupMapControls() {
        const zoomInBtn = document.getElementById('zoomInBtn');
        const zoomOutBtn = document.getElementById('zoomOutBtn');
        const resetBtn = document.getElementById('resetBtn');

        zoomInBtn.addEventListener('click', () => {
            this.zoom(0.2);
        });

        zoomOutBtn.addEventListener('click', () => {
            this.zoom(-0.2);
        });

        resetBtn.addEventListener('click', () => {
            this.resetView();
        });

        // 滚轮缩放
        this.mapWrapper.addEventListener('wheel', (e) => {
            e.preventDefault();
            const delta = e.deltaY > 0 ? -0.1 : 0.1;
            this.zoom(delta);
        });

        // 拖拽平移
        this.mapWrapper.addEventListener('mousedown', (e) => {
            if (e.target.closest('.control-panel') || e.target.closest('.detail-panel')) {
                return;
            }

            this.isDragging = true;
            this.startDrag = {
                x: e.clientX - this.currentPan.x,
                y: e.clientY - this.currentPan.y
            };
            this.mapWrapper.style.cursor = 'grabbing';
        });

        document.addEventListener('mousemove', (e) => {
            if (!this.isDragging) return;

            this.currentPan.x = e.clientX - this.startDrag.x;
            this.currentPan.y = e.clientY - this.startDrag.y;
            this.applyTransform();
        });

        document.addEventListener('mouseup', () => {
            this.isDragging = false;
            this.mapWrapper.style.cursor = 'grab';
        });

        // 双击重置
        this.svg.addEventListener('dblclick', () => {
            this.resetView();
        });
    }

    // 缩放
    zoom(delta) {
        this.currentZoom = Math.max(0.5, Math.min(3, this.currentZoom + delta));
        this.applyTransform();
    }

    // 应用变换
    applyTransform() {
        this.svg.style.transform = `translate(${this.currentPan.x}px, ${this.currentPan.y}px) scale(${this.currentZoom})`;
    }

    // 重置视图
    resetView() {
        this.currentZoom = 1;
        this.currentPan = { x: 0, y: 0 };
        this.applyTransform();
    }
}

// 初始化应用
document.addEventListener('DOMContentLoaded', () => {
    new ShanghaiMetroApp();
});
