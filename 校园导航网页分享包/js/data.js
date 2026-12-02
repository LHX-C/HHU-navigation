(function () {
  const places = [
    { name: '北门', shortName: '北门 3号', source: '北门', group: '四个校门', x: 500, y: 60, type: 'gate' },
    { name: '西门', shortName: '西门 4号', source: '西门', group: '四个校门', x: 58, y: 360, type: 'gate' },
    { name: '东门', shortName: '东门 2号', source: '东门', group: '四个校门', x: 942, y: 355, type: 'gate' },
    { name: '南门', shortName: '南门 1号', source: '南门', group: '四个校门', x: 500, y: 670, type: 'gate' },
    { name: '图书馆', shortName: '图书馆', source: '01', group: '教学与学院', x: 510, y: 320 },
    { name: '公共教学楼', shortName: '公共教学楼', source: '02', group: '教学与学院', x: 490, y: 220 },
    { name: '学生服务中心', shortName: '学生服务中心', source: '03', group: '服务与餐饮', x: 600, y: 345 },
    { name: '行政楼', shortName: '行政楼', source: '06', group: '教学与学院', x: 515, y: 470 },
    { name: '人工智能与自动化学院楼', shortName: '人工智能与自动化学院', source: '22', group: '教学与学院', x: 300, y: 315 },
    { name: '信息科学与工程学院', shortName: '信息科学与工程学院', source: '20–21', group: '教学与学院', x: 250, y: 425 },
    { name: '水土保持与应急管理学院', shortName: '水土保持与应急管理', source: '23', group: '教学与学院', x: 300, y: 535 },
    { name: '经济与金融学院', shortName: '经济与金融学院', source: '33', group: '教学与学院', x: 435, y: 155 },
    { name: '未来技术学院', shortName: '未来技术学院', source: '32', group: '教学与学院', x: 230, y: 160 },
    { name: '明义书院与国际交流中心', shortName: '明义书院 / 国际交流', source: '30–31', group: '文化与运动', x: 145, y: 255 },
    { name: '学生宿舍一区', shortName: '宿舍一区 11–18', source: '11–18', group: '宿舍区', x: 150, y: 485 },
    { name: '一食堂', shortName: '一食堂', source: '19', group: '服务与餐饮', x: 145, y: 385, stopMinutes: 30 },
    { name: '学生宿舍二区', shortName: '宿舍二区 36–41', source: '36–41', group: '宿舍区', x: 735, y: 155 },
    { name: '二食堂', shortName: '二食堂', source: '42', group: '服务与餐饮', x: 845, y: 275, stopMinutes: 30 },
    { name: '学生宿舍三区', shortName: '宿舍三区 45–53', source: '45–53', group: '宿舍区', x: 875, y: 445 },
    { name: '三食堂', shortName: '三食堂', source: '54', group: '服务与餐饮', x: 880, y: 555, stopMinutes: 30 },
    { name: '体育运动区', shortName: '体育运动区', source: '08–10、43', group: '文化与运动', x: 155, y: 620 },
    { name: '校医院', shortName: '校医院', source: '60', group: '服务与餐饮', x: 910, y: 360 },
    { name: '机电学院与工程训练中心', shortName: '机电学院 / 工程训练', source: '57–59', group: '教学与学院', x: 690, y: 615 },
    { name: '新能源与材料学院', shortName: '新能源 / 材料学院', source: '55–56', group: '教学与学院', x: 820, y: 615 },
    { name: '展览馆、音乐厅与剧场', shortName: '展览 / 音乐 / 剧场', source: '04、05、07', group: '文化与运动', x: 600, y: 480 }
  ];

  const groups = {
    '四个校门': [0, 1, 2, 3],
    '教学与学院': [4, 5, 7, 8, 9, 10, 11, 12, 22, 23],
    '宿舍区': [14, 16, 18],
    '服务与餐饮': [6, 15, 17, 19, 21],
    '文化与运动': [13, 20, 24]
  };

  const roadData = [
    [0, 5, 180], [0, 11, 240], [0, 16, 300], [1, 15, 160, { stairs: true }], [1, 14, 220],
    [1, 8, 320, { stairs: true, congestionDelaySeconds: 90 }], [2, 17, 230], [2, 18, 180], [2, 21, 100], [3, 20, 340],
    [3, 22, 210], [3, 23, 420], [5, 4, 120], [5, 11, 150], [5, 24, 190],
    [5, 8, 260], [4, 6, 110], [4, 7, 155], [4, 24, 200], [6, 7, 145],
    [6, 16, 220], [6, 17, 190], [6, 24, 130], [7, 9, 290], [7, 18, 320],
    [7, 22, 210], [7, 24, 130], [8, 9, 150], [8, 12, 200], [8, 15, 190],
    [9, 10, 150], [9, 14, 210], [10, 20, 160], [10, 22, 410], [12, 13, 150],
    [13, 14, 250], [13, 15, 180], [14, 20, 160], [16, 17, 170],
    [17, 18, 220], [18, 19, 170], [18, 21, 130], [19, 23, 210], [20, 22, 520],
    [22, 23, 160], [22, 24, 190], [4, 8, 235], [6, 21, 300],
    [7, 3, 240], [12, 11, 225]
  ];

  function roadKey(first, second) {
    return first < second ? `${first}-${second}` : `${second}-${first}`;
  }

  // Based on the schematic map. Cycling is allowed only on these main roads.
  const mainRoads = new Set([
    '0-5', '0-11', '0-16', '1-14', '2-17', '2-18', '2-21', '3-7', '3-20', '3-22',
    '4-5', '4-6', '4-7', '4-8', '5-8', '6-16', '6-17', '7-9', '7-18', '7-22', '7-24',
    '8-9', '8-12', '8-15', '9-10', '9-14', '10-20', '11-12', '12-13', '13-14',
    '16-17', '18-19', '19-23', '22-23'
  ]);

  // Signed grades are demonstration values in the listed from → to direction.
  const defaultGrades = {
    '0>16': 0.03,
    '7>22': -0.035,
    '8>12': 0.045,
    '9>10': 0.055,
    '16>17': -0.025
  };
  const maxGrade = 0.30;

  const roads = roadData.map(([from, to, distance, details = {}]) => ({
    from,
    to,
    distance,
    stairs: Boolean(details.stairs),
    congestionDelaySeconds: details.congestionDelaySeconds || 0,
    isMainRoad: mainRoads.has(roadKey(from, to)),
    grade: defaultGrades[`${from}>${to}`] ?? 0,
    key: roadKey(from, to)
  }));

  window.CampusNavData = { places, groups, roads, maxGrade, mapSize: { width: 1000, height: 710 } };
})();
