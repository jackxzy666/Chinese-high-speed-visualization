/** 报告区：站间距柱状图（复用仓库内置的 ECharts）。 */
const { STATIONS } = window.__JG;

function render() {
  const el = document.getElementById('chart-gap');
  if (!el || !window.echarts) return;
  const chart = echarts.init(el, null, { renderer: 'canvas' });
  const names = STATIONS.slice(1).map((s) => s.name);
  const gaps = STATIONS.slice(1).map((s, i) => s.km - STATIONS[i].km);
  chart.setOption({
    animationDuration: 900,
    grid: { left: 44, right: 16, top: 28, bottom: 72 },
    tooltip: { trigger: 'axis', formatter: (p) => `${p[0].name}<br/>站间距 <b>${p[0].value} km</b>` },
    xAxis: {
      type: 'category', data: names, axisLabel: { rotate: 60, color: '#98aba7', fontSize: 11, interval: 0 },
      axisLine: { lineStyle: { color: 'rgba(226,240,236,0.13)' } }, axisTick: { show: false },
    },
    yAxis: {
      type: 'value', splitLine: { lineStyle: { color: 'rgba(226,240,236,0.07)' } },
      axisLabel: { color: '#5d706d' },
    },
    series: [{
      type: 'bar', data: gaps, barWidth: '62%',
      itemStyle: { color: '#e58d35', borderRadius: [2, 2, 0, 0] },
      emphasis: { itemStyle: { color: '#f4ae60' } },
    }],
  });
  addEventListener('resize', () => chart.resize());
}

if (document.readyState === 'loading') addEventListener('DOMContentLoaded', render);
else render();
