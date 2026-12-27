// Form Atlas v5.7.0 52d980fc2085b13f1fe7ddf9e0075365105bda21
const atlasTables={
  "muscles": {
    "chest": {
      "name": "胸"
    },
    "chest-upper": {
      "name": "胸上束",
      "parent": "chest",
      "goal": [
        4,
        6
      ]
    },
    "chest-mid": {
      "name": "胸中束",
      "parent": "chest",
      "goal": [
        8,
        10
      ]
    },
    "back": {
      "name": "背"
    },
    "back-lats": {
      "name": "背阔肌",
      "parent": "back",
      "goal": [
        8,
        10
      ]
    },
    "back-rhomboids": {
      "name": "菱形肌",
      "parent": "back",
      "goal": [
        4,
        6
      ]
    },
    "back-traps": {
      "name": "斜方肌",
      "parent": "back"
    },
    "back-erectors": {
      "name": "竖脊肌",
      "parent": "back"
    },
    "deltoid": {
      "name": "三角肌"
    },
    "deltoid-front": {
      "name": "肩前束",
      "parent": "deltoid"
    },
    "deltoid-side": {
      "name": "肩中束",
      "parent": "deltoid",
      "goal": [
        12,
        16
      ]
    },
    "deltoid-rear": {
      "name": "肩后束",
      "parent": "deltoid",
      "goal": [
        10,
        12
      ]
    },
    "biceps": {
      "name": "肱二头肌",
      "goal": [
        8,
        10
      ]
    },
    "biceps-long": {
      "name": "肱二头肌长头",
      "parent": "biceps"
    },
    "biceps-short": {
      "name": "肱二头肌短头",
      "parent": "biceps"
    },
    "triceps": {
      "name": "肱三头肌",
      "goal": [
        6,
        8
      ]
    },
    "triceps-long": {
      "name": "肱三头肌长头",
      "parent": "triceps"
    },
    "triceps-lateral": {
      "name": "肱三头肌外侧头",
      "parent": "triceps"
    },
    "triceps-medial": {
      "name": "肱三头肌内侧头",
      "parent": "triceps"
    },
    "core": {
      "name": "腹部"
    },
    "abs": {
      "name": "腹直肌",
      "parent": "core",
      "goal": [
        10,
        12
      ]
    },
    "legs": {
      "name": "腿部"
    },
    "quads": {
      "name": "股四头肌",
      "parent": "legs",
      "goal": [
        6,
        8
      ]
    },
    "hamstrings": {
      "name": "腘绳肌",
      "parent": "legs",
      "goal": [
        6,
        8
      ]
    },
    "calves": {
      "name": "小腿",
      "parent": "legs",
      "goal": [
        4,
        6
      ]
    }
  },
  "preset": {
    "胸/杠铃平板卧推": {
      "primary": [
        "chest-mid"
      ],
      "secondary": [
        "deltoid-front",
        "triceps"
      ]
    },
    "胸/哑铃上斜卧推": {
      "primary": [
        "chest-upper"
      ],
      "secondary": [
        "deltoid-front",
        "triceps"
      ]
    },
    "胸/器械平板卧推": {
      "primary": [
        "chest-mid"
      ],
      "secondary": [
        "deltoid-front",
        "triceps"
      ]
    },
    "胸/上斜杠铃卧推": {
      "primary": [
        "chest-upper"
      ],
      "secondary": [
        "deltoid-front",
        "triceps"
      ]
    },
    "胸/上斜器械卧推": {
      "primary": [
        "chest-upper"
      ],
      "secondary": [
        "deltoid-front",
        "triceps"
      ]
    },
    "胸/哑铃平板卧推": {
      "primary": [
        "chest-mid"
      ],
      "secondary": [
        "deltoid-front",
        "triceps"
      ]
    },
    "胸/器械夹胸": {
      "primary": [
        "chest-mid"
      ],
      "secondary": [
        "deltoid-front"
      ]
    },
    "胸/哑铃飞鸟": {
      "primary": [
        "chest-mid"
      ],
      "secondary": [
        "deltoid-front"
      ]
    },
    "背/对握高位下拉": {
      "primary": [
        "back-lats"
      ],
      "secondary": [
        "biceps"
      ]
    },
    "背/单臂器械高位下拉": {
      "primary": [
        "back-lats"
      ],
      "secondary": [
        "biceps"
      ]
    },
    "背/直臂下压": {
      "primary": [
        "back-lats"
      ],
      "secondary": [
        "triceps-long"
      ]
    },
    "背/单手器械划船": {
      "primary": [
        "back-lats"
      ],
      "secondary": [
        "back-rhomboids",
        "deltoid-rear",
        "biceps"
      ]
    },
    "背/开肘器械划船": {
      "primary": [
        "back-rhomboids"
      ],
      "secondary": [
        "deltoid-rear",
        "back-traps",
        "biceps"
      ]
    },
    "背/器械下压": {
      "primary": [
        "back-lats"
      ],
      "secondary": [
        "triceps-long"
      ]
    },
    "背/高位下拉": {
      "primary": [
        "back-lats"
      ],
      "secondary": [
        "biceps"
      ]
    },
    "背/杠铃划船": {
      "primary": [
        "back-rhomboids"
      ],
      "secondary": [
        "back-lats",
        "deltoid-rear",
        "biceps"
      ]
    },
    "肩/器械侧平举": {
      "primary": [
        "deltoid-side"
      ],
      "secondary": []
    },
    "肩/器械侧平举（抓手版）": {
      "primary": [
        "deltoid-side"
      ],
      "secondary": []
    },
    "肩/单臂龙门架Y举": {
      "primary": [
        "deltoid-side"
      ],
      "secondary": [
        "back-traps"
      ]
    },
    "肩/单臂龙门架 Y 举": {
      "primary": [
        "deltoid-side"
      ],
      "secondary": [
        "back-traps"
      ]
    },
    "肩/单臂绳索侧平举": {
      "primary": [
        "deltoid-side"
      ],
      "secondary": []
    },
    "肩/器械坐姿推举": {
      "primary": [
        "deltoid-front"
      ],
      "secondary": [
        "deltoid-side",
        "triceps"
      ]
    },
    "肩/Y举": {
      "primary": [
        "deltoid-side"
      ],
      "secondary": [
        "back-traps"
      ]
    },
    "肩/器械反向飞鸟": {
      "primary": [
        "deltoid-rear"
      ],
      "secondary": [
        "back-rhomboids",
        "back-traps"
      ]
    },
    "肩/反向飞鸟": {
      "primary": [
        "deltoid-rear"
      ],
      "secondary": [
        "back-rhomboids",
        "back-traps"
      ]
    },
    "肩/绳索面拉": {
      "primary": [
        "deltoid-rear"
      ],
      "secondary": [
        "back-rhomboids",
        "back-traps"
      ]
    },
    "肩/面拉": {
      "primary": [
        "deltoid-rear"
      ],
      "secondary": [
        "back-rhomboids",
        "back-traps"
      ]
    },
    "肱二/坐姿绳索弯举": {
      "primary": [
        "biceps"
      ],
      "secondary": []
    },
    "肱二/锤式弯举": {
      "primary": [
        "biceps"
      ],
      "secondary": []
    },
    "肱二/蜘蛛弯举": {
      "primary": [
        "biceps"
      ],
      "secondary": []
    },
    "肱二/器械弯举": {
      "primary": [
        "biceps"
      ],
      "secondary": []
    },
    "肱三/仰卧杠铃臂屈伸": {
      "primary": [
        "triceps"
      ],
      "secondary": []
    },
    "肱三/绳索下压": {
      "primary": [
        "triceps"
      ],
      "secondary": []
    },
    "肱三/单臂臂屈伸": {
      "primary": [
        "triceps"
      ],
      "secondary": []
    },
    "腹/器械卷腹": {
      "primary": [
        "abs"
      ],
      "secondary": []
    },
    "腹/绳索卷腹": {
      "primary": [
        "abs"
      ],
      "secondary": []
    },
    "腹/反向卷腹": {
      "primary": [
        "abs"
      ],
      "secondary": []
    },
    "腹/悬垂举腿": {
      "primary": [
        "abs"
      ],
      "secondary": []
    },
    "腿/颈前深蹲": {
      "primary": [
        "quads"
      ],
      "secondary": [
        "back-erectors"
      ]
    },
    "腿/保加利亚分腿蹲": {
      "primary": [
        "quads"
      ],
      "secondary": [
        "hamstrings"
      ]
    },
    "腿/腿举": {
      "primary": [
        "quads"
      ],
      "secondary": [
        "hamstrings"
      ]
    },
    "腿/器械腿举": {
      "primary": [
        "quads"
      ],
      "secondary": [
        "hamstrings"
      ]
    },
    "腿/单腿硬拉": {
      "primary": [
        "hamstrings"
      ],
      "secondary": [
        "back-erectors"
      ]
    },
    "腿/罗马尼亚硬拉": {
      "primary": [
        "hamstrings"
      ],
      "secondary": [
        "back-erectors"
      ]
    },
    "腿/站姿提踵": {
      "primary": [
        "calves"
      ],
      "secondary": []
    },
    "腿/坐姿提踵": {
      "primary": [
        "calves"
      ],
      "secondary": []
    }
  },
  "broad": {
    "胸": "chest-mid",
    "背": "back-lats",
    "肩": "deltoid",
    "肱二": "biceps",
    "肱三": "triceps",
    "腹": "core",
    "腿": "legs"
  },
  "equipment": {
    "machineLateralRaiseGrip": {
      "id": "machineLateralRaiseGrip",
      "name": "抓手版侧平举机",
      "part": "肩",
      "exercise": "器械侧平举"
    }
  }
};
if(typeof module!=="undefined")module.exports=atlasTables;
