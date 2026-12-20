/* XenoWeather — per-station observation timelines shown at the bottom of the
   planet dossier. Entries are historical facts (discovery, missions, notable
   findings); the weather shown elsewhere stays fictional. Sources: NASA/JPL
   mission histories and IAU records. Add a station by adding one key here. */

window.XENO_TIMELINE = {
  sun: [
    { y: '1610', zh: '伽利略用望远镜观测到太阳黑子。', en: 'Galileo observes sunspots through a telescope.' },
    { y: '1859', zh: '卡林顿首次记录到太阳耀斑。', en: 'Richard Carrington records the first solar flare.' },
    { y: '1868', zh: '日食光谱中发现氦元素。', en: 'Helium is discovered in the solar spectrum during an eclipse.' },
    { y: '1995', zh: 'SOHO 太阳与日球层探测器发射。', en: 'The SOHO solar observatory is launched.' },
    { y: '2018', zh: '帕克太阳探测器发射。', en: 'Parker Solar Probe is launched.' },
    { y: '2021', zh: '帕克太阳探测器首次飞入日冕，2024 年创下最近距离纪录。', en: 'Parker Solar Probe first flies through the corona; in 2024 it sets the closest approach record.' }
  ],
  mercury: [
    { y: '1631', zh: '加桑迪首次观测到预报的水星凌日。', en: 'Gassendi observes the first predicted transit of Mercury.' },
    { y: '1974', zh: '水手 10 号首次飞掠水星。', en: 'Mariner 10 makes the first flyby of Mercury.' },
    { y: '2011', zh: '信使号进入水星轨道。', en: 'MESSENGER enters orbit around Mercury.' },
    { y: '2018', zh: '贝皮可伦坡号发射，计划 2026 年入轨。', en: 'BepiColombo launches, aiming to enter orbit in 2026.' },
    { y: '2024', zh: '贝皮可伦坡号完成第五次水星飞掠。', en: 'BepiColombo completes its fifth Mercury flyby.' }
  ],
  venus: [
    { y: '1761', zh: '罗蒙诺索夫在金星凌日时观测到其大气。', en: 'Lomonosov detects the atmosphere of Venus during a transit.' },
    { y: '1962', zh: '水手 2 号飞掠金星，成为首个成功的行星飞掠任务。', en: 'Mariner 2 flies past Venus, the first successful planetary flyby.' },
    { y: '1970', zh: '金星 7 号首次在另一颗行星上软着陆。', en: 'Venera 7 makes the first soft landing on another planet.' },
    { y: '1990', zh: '麦哲伦号进入轨道，用雷达测绘金星全球地形。', en: 'Magellan enters orbit and maps Venus with radar.' },
    { y: '2021', zh: 'NASA 选定 DAVINCI 与 VERITAS 两项金星探测任务。', en: 'NASA selects the DAVINCI and VERITAS Venus missions.' }
  ],
  earth: [
    { y: '1960', zh: 'TIROS-1 发射，成为首颗气象卫星。', en: 'TIROS-1 launches as the first weather satellite.' },
    { y: '1968', zh: '阿波罗 8 号在绕月时拍下“地出”。', en: 'Apollo 8 captures the Earthrise photograph from lunar orbit.' },
    { y: '1972', zh: '阿波罗 17 号拍下“蓝色弹珠”。', en: 'Apollo 17 captures the Blue Marble photograph.' },
    { y: '1990', zh: '旅行者 1 号回头拍下“暗淡蓝点”。', en: 'Voyager 1 looks back and takes the Pale Blue Dot image.' }
  ],
  moon: [
    { y: '1610', zh: '伽利略出版首份月面观测图。', en: 'Galileo publishes the first observations of the Moon surface.' },
    { y: '1959', zh: '月球 3 号首次拍到月球背面。', en: 'Luna 3 returns the first pictures of the lunar far side.' },
    { y: '1969', zh: '阿波罗 11 号完成首次载人登月。', en: 'Apollo 11 makes the first crewed lunar landing.' },
    { y: '1970', zh: '月球 16 号完成首次无人采样返回。', en: 'Luna 16 makes the first automated lunar sample return.' },
    { y: '2019', zh: '嫦娥四号首次在月球背面软着陆。', en: "Chang'e 4 makes the first soft landing on the lunar far side." },
    { y: '2024', zh: '嫦娥六号首次从月球背面采样返回。', en: "Chang'e 6 brings back the first samples from the lunar far side." }
  ],
  mars: [
    { y: '1610', zh: '伽利略首次用望远镜观测火星。', en: 'Galileo first observes Mars through a telescope.' },
    { y: '1877', zh: '斯基帕雷利绘制出著名的火星“运河”图。', en: 'Schiaparelli draws the famous map of Martian "canali".' },
    { y: '1971', zh: '水手 9 号进入火星轨道。', en: 'Mariner 9 enters orbit around Mars.' },
    { y: '1976', zh: '海盗 1 号首次在火星成功着陆。', en: 'Viking 1 makes the first successful landing on Mars.' },
    { y: '1997', zh: '探路者号着陆，旅居者号成为第一辆火星车。', en: 'Pathfinder lands and Sojourner becomes the first Mars rover.' },
    { y: '2012', zh: '好奇号着陆盖尔陨石坑。', en: 'Curiosity lands in Gale Crater.' },
    { y: '2021', zh: '天问一号、祝融号着陆，机智号完成地外首次动力飞行。', en: 'Tianwen-1 and Zhurong land; Ingenuity makes the first powered flight on another planet.' }
  ],
  jupiter: [
    { y: '1610', zh: '伽利略发现四颗伽利略卫星。', en: 'Galileo discovers the four Galilean moons.' },
    { y: '1665', zh: '卡西尼注意到木星表面的“大红斑”。', en: 'Cassini notes the Great Red Spot on Jupiter.' },
    { y: '1979', zh: '旅行者 1 号发现木星环。', en: "Voyager 1 discovers Jupiter's ring." },
    { y: '1994', zh: '苏梅克-列维 9 号彗星撞击木星。', en: 'Comet Shoemaker-Levy 9 collides with Jupiter.' },
    { y: '1995', zh: '伽利略号进入木星轨道。', en: 'Galileo enters orbit around Jupiter.' },
    { y: '2016', zh: '朱诺号进入木星轨道。', en: 'Juno enters orbit around Jupiter.' }
  ],
  saturn: [
    { y: '1610', zh: '伽利略观察到土星两侧的“耳朵”。', en: 'Galileo sees the "ears" on either side of Saturn.' },
    { y: '1659', zh: '惠更斯发表《土星系统》，解释土星环。', en: 'Huygens publishes Systema Saturnium, explaining the rings.' },
    { y: '1675', zh: '卡西尼发现土星环中的缝隙（卡西尼缝）。', en: 'Cassini discovers the gap in the rings later named for him.' },
    { y: '1979', zh: '先驱者 11 号飞掠土星。', en: 'Pioneer 11 flies past Saturn.' },
    { y: '2004', zh: '卡西尼号进入土星轨道。', en: 'Cassini enters orbit around Saturn.' },
    { y: '2005', zh: '惠更斯号着陆土卫六。', en: 'Huygens lands on Titan.' },
    { y: '2017', zh: '卡西尼号完成“壮丽终章”，坠入土星大气。', en: 'Cassini ends its mission with a plunge into Saturn.' }
  ],
  uranus: [
    { y: '1781', zh: '赫歇尔发现天王星。', en: 'William Herschel discovers Uranus.' },
    { y: '1787', zh: '赫歇尔发现天卫三和天卫四。', en: 'Herschel discovers Titania and Oberon.' },
    { y: '1977', zh: '天文学家在恒星掩星中观测到天王星环。', en: 'Astronomers detect the rings of Uranus during a stellar occultation.' },
    { y: '1986', zh: '旅行者 2 号飞掠天王星。', en: 'Voyager 2 flies past Uranus.' }
  ],
  neptune: [
    { y: '1846', zh: '伽勒依据勒维耶的计算发现海王星。', en: "Galle discovers Neptune from Le Verrier's calculations." },
    { y: '1846', zh: '拉塞尔发现海卫一。', en: 'Lassell discovers Triton.' },
    { y: '1989', zh: '旅行者 2 号飞掠海王星。', en: 'Voyager 2 flies past Neptune.' },
    { y: '2011', zh: '海王星完成自发现以来的第一个公转周期。', en: 'Neptune completes its first orbit since its discovery.' }
  ],
  pluto: [
    { y: '1930', zh: '汤博发现冥王星。', en: 'Clyde Tombaugh discovers Pluto.' },
    { y: '1978', zh: '詹姆斯·克里斯蒂发现冥卫一卡戎。', en: "James Christy discovers Pluto's moon Charon." },
    { y: '2006', zh: '国际天文学联合会将冥王星重新分类为矮行星。', en: 'The IAU reclassifies Pluto as a dwarf planet.' },
    { y: '2015', zh: '新视野号飞掠冥王星。', en: 'New Horizons flies past Pluto.' }
  ],
  titan: [
    { y: '1655', zh: '惠更斯发现土卫六。', en: 'Christiaan Huygens discovers Titan.' },
    { y: '1944', zh: '柯伊伯确认土卫六拥有甲烷大气。', en: 'Gerard Kuiper confirms that Titan has a methane atmosphere.' },
    { y: '1980', zh: '旅行者 1 号飞掠土卫六。', en: 'Voyager 1 flies past Titan.' },
    { y: '2005', zh: '惠更斯号在土卫六着陆。', en: 'Huygens lands on Titan.' },
    { y: '2006', zh: '卡西尼号用雷达发现土卫六的液态湖泊。', en: 'Cassini detects liquid lakes on Titan with radar.' },
    { y: '2028', zh: '蜻蜓号旋翼机计划发射，前往土卫六。', en: 'The Dragonfly rotorcraft is scheduled to launch for Titan.' }
  ],
  europa: [
    { y: '1610', zh: '伽利略发现木卫二。', en: 'Galileo discovers Europa.' },
    { y: '1979', zh: '旅行者号拍到木卫二交错的冰壳裂纹。', en: "Voyager images Europa's criss-cross ice fractures." },
    { y: '1996', zh: '伽利略号磁场测量提供地下海洋的证据。', en: 'Galileo magnetometer data provide evidence of a subsurface ocean.' },
    { y: '2023', zh: '韦布望远镜在木卫二检测到二氧化碳。', en: 'JWST detects carbon dioxide on Europa.' },
    { y: '2024', zh: '欧罗巴快船发射，预计 2030 年抵达。', en: 'Europa Clipper launches, due to arrive in 2030.' }
  ],
  io: [
    { y: '1610', zh: '伽利略发现木卫一。', en: 'Galileo discovers Io.' },
    { y: '1979', zh: '旅行者 1 号发现木卫一的活火山。', en: 'Voyager 1 discovers active volcanism on Io.' },
    { y: '1995', zh: '伽利略号进入木星轨道。', en: 'Galileo enters orbit around Jupiter.' },
    { y: '2023', zh: '欧空局木星冰卫星探测器 JUICE 发射。', en: 'ESA launches the JUICE mission to the Jovian moons.' }
  ],
  enceladus: [
    { y: '1789', zh: '赫歇尔发现土卫二。', en: 'William Herschel discovers Enceladus.' },
    { y: '1980', zh: '旅行者 1 号飞掠土卫二。', en: 'Voyager 1 flies past Enceladus.' },
    { y: '2005', zh: '卡西尼号发现土卫二南极的冰羽。', en: "Cassini discovers ice plumes at Enceladus's south pole." },
    { y: '2014', zh: '重力测量证实土卫二地下存在海洋。', en: 'Gravity measurements confirm a subsurface ocean on Enceladus.' },
    { y: '2017', zh: '卡西尼号在冰羽中检测到氢分子。', en: 'Cassini detects molecular hydrogen in the plumes.' }
  ]
};
