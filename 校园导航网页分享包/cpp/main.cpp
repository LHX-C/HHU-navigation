// 基础环境。标准库用于输入输出、字符串处理和数值运算。
#include <clocale>   // 提供 setlocale，用于设置运行时区域环境。
#include <cmath>     // 提供 ceil、abs 和 isfinite 等数值函数。
#include <cstdlib>   // 提供 exit，用于在输入结束时退出程序。
#include <iostream>  // 提供 cin 和 cout，用于控制台输入输出。
#include <limits>    // 提供数值边界、正无穷以及流长度上限。
#include <sstream>   // 提供字符串流，用于解析坡度、格式化输出。
#include <string>    // 提供 string、字符串查找和 to_string。

#ifdef _WIN32        // Windows 编译时才引入控制台相关接口。
#define NOMINMAX     // 避免 Windows 头文件定义 min、max 宏。
#include <windows.h> // 提供设置控制台 UTF-8 代码页的函数和常量。
#endif               // 结束 Windows 专用头文件区。

using namespace std; // 以下可直接使用 string、cout 等标准库名称。

// 知识点（6.1.2 图的基本术语、6.4.2 邻接表）
// 地点是顶点，室外道路是连接。用成对有向弧表示双向通行，坡度和封闭状态按方向保存。
struct Road {                            // 定义一条物理道路的原始数据。
    int from;                            // 正向出发地点的数组下标。
    int to;                              // 正向到达地点的数组下标。
    int distance;                        // 两个方向共用的道路长度，单位为米。
    bool mainRoad;                       // 是否为骑行允许使用的大路。
    double slopePercent = 0;             // 正向默认坡度百分数，正值表示上坡。
    int delay = 0;                       // 预计附加等候时间，单位为秒。
    bool stairs = false;                 // 是否有台阶，供骑行和平缓偏好筛选。
};                                       // 结束物理道路类型定义。

struct Edge {                            // 定义邻接表中一条具有明确方向的弧。
    int to;                              // 该弧所指向的邻接顶点。
    int next;                            // 同一起点的下一条出弧下标，-1 表示表尾。
    int roadIndex;                       // 关联原始道路，复用距离和道路类型。
    double slopePercent;                 // 沿这条弧行进时使用的带符号坡度。
    bool closed;                         // 记录该方向是否临时封闭。
};                                       // 结束有向弧类型定义。

enum class RoutePreference {             // 用枚举表示路线的优化目标。
    Distance,                            // 以道路长度作为权重。
    Time,                                // 以预计行进时间作为权重。
    Accessible                           // 避开台阶，并对坡度增加代价。
};                                       // 结束路线偏好定义。

enum class TravelMode {                  // 用枚举表示出行方式。
    Walk,                                // 按步行规则筛选道路和计算速度。
    Bicycle                              // 按骑行规则筛选大路和计算速度。
};                                       // 结束出行方式定义。

constexpr int PLACE_COUNT = 25;          // 校园示意图中的顶点总数。
constexpr int MAX_STOPS = 5;             // 一次查询可添加的途经点上限。
constexpr int MAX_CHECKPOINTS = MAX_STOPS + 2; // 检查点还包括起点和终点。
constexpr int MAX_SLOPE_PERCENT = 30;    // 允许输入的坡度百分数绝对值上限。
constexpr double INF = numeric_limits<double>::infinity(); // 未找到通路时使用正无穷。

struct RouteResult {                     // 保存两个检查点之间的单段路线。
    bool reachable = false;              // 默认标记为不可达。
    int edges[PLACE_COUNT - 1]{};        // 按行进顺序保存弧下标，简单路径最多有 V-1 条弧。
    int edgeCount = 0;                   // 已写入路径数组的弧数。
    int distance = 0;                    // 实际行进距离，单位为米。
    int seconds = 0;                     // 预计行进用时，单位为秒。
};                                       // 结束单段路线结果定义。

// 知识点（4.4.2 数组的顺序存储）
// 地点名称、分类以顶点下标直接对应。界面编号从 1 开始，内部数组下标从 0 开始。
const string PLACE_NAMES[PLACE_COUNT] = { // 按顶点顺序保存校园地点名称。
    "北门", "西门", "东门", "南门", "图书馆", // 顶点 0～4：四个校门和图书馆。
    "公共教学楼", "学生服务中心", "行政楼", "人工智能与自动化学院楼", "信息科学与工程学院", // 顶点 5～9：教学、行政和服务地点。
    "水土保持与应急管理学院", "经济与金融学院", "未来技术学院", "明义书院与国际交流中心", "学生宿舍一区", // 顶点 10～14：学院、书院和宿舍一区。
    "一食堂", "学生宿舍二区", "二食堂", "学生宿舍三区", "三食堂", // 顶点 15～19：食堂和宿舍。
    "体育运动区", "校医院", "机电学院与工程训练中心", "新能源与材料学院", "展览馆、音乐厅与剧场" // 顶点 20～24：运动、医疗、教学和文化地点。
};                                       // 结束地点名称数组。

const string PLACE_GROUPS[PLACE_COUNT] = { // 与名称数组使用相同下标，记录地点分类。
    "四个校门", "四个校门", "四个校门", "四个校门", "教学与学院", // 对应顶点 0～4。
    "教学与学院", "服务与餐饮", "教学与学院", "教学与学院", "教学与学院", // 对应顶点 5～9。
    "教学与学院", "教学与学院", "教学与学院", "文化与运动", "宿舍区", // 对应顶点 10～14。
    "服务与餐饮", "宿舍区", "服务与餐饮", "宿舍区", "服务与餐饮", // 对应顶点 15～19。
    "文化与运动", "服务与餐饮", "教学与学院", "教学与学院", "文化与运动" // 对应顶点 20～24。
};                                       // 结束地点分类数组。

// 各行依次记录起点、终点、距离、大路标志、正向坡度（%）、延迟和台阶。
// 大路分类和默认坡度均为演示数据。
const Road ROADS[] = {                  // 保存所有物理道路，数组长度由初始化项推导。
    {0, 5, 180, true}, {0, 11, 240, true}, {0, 16, 300, true, 3}, {1, 15, 160, false, 0, 0, true}, // 道路 1～4，0→16 上坡 3%，1↔15 有台阶。
    {1, 14, 220, true}, {1, 8, 320, false, 0, 90, true}, {2, 17, 230, true}, {2, 18, 180, true}, // 道路 5～8，1↔8 有台阶并增加 90 秒。
    {2, 21, 100, true}, {3, 20, 340, true}, {3, 22, 210, true}, {3, 23, 420, false}, // 道路 9～12，连接东门和南门周边地点。
    {5, 4, 120, true}, {5, 11, 150, false}, {5, 24, 190, false}, {5, 8, 260, true}, // 道路 13～16，从公共教学楼连接周边地点。
    {4, 6, 110, true}, {4, 7, 155, true}, {4, 24, 200, false}, {6, 7, 145, false}, // 道路 17～20，连接图书馆和学生服务中心一带。
    {6, 16, 220, true}, {6, 17, 190, true}, {6, 24, 130, false}, {7, 9, 290, true}, // 道路 21～24，连接服务中心和行政楼周边。
    {7, 18, 320, true}, {7, 22, 210, true, -3.5}, {7, 24, 130, true}, {8, 9, 150, true}, // 道路 25～28，7→22 默认下坡 3.5%。
    {8, 12, 200, true, 4.5}, {8, 15, 190, true}, {9, 10, 150, true, 5.5}, {9, 14, 210, true}, // 道路 29～32，8→12 和 9→10 是不同坡度的上坡。
    {10, 20, 160, true}, {10, 22, 410, false}, {12, 13, 150, true}, {13, 14, 250, true}, // 道路 33～36，含 10↔22 小路。
    {13, 15, 180, false}, {14, 20, 160, false}, {16, 17, 170, true, -2.5}, {17, 18, 220, false}, // 道路 37～40，16→17 默认下坡 2.5%。
    {18, 19, 170, true}, {18, 21, 130, false}, {19, 23, 210, true}, {20, 22, 520, false}, // 道路 41～44，大小路交错连接宿舍、食堂和运动区。
    {22, 23, 160, true}, {22, 24, 190, false}, {4, 8, 235, true}, {6, 21, 300, false}, // 道路 45～48，含图书馆到人工智能与自动化学院楼的大路。
    {7, 3, 240, true}, {12, 11, 225, true} // 道路 49～50，分别连接行政楼与南门、未来技术学院与经济与金融学院。
};                                       // 结束物理道路数组。

constexpr int ROAD_COUNT = sizeof(ROADS) / sizeof(ROADS[0]); // 数组字节数除以单条记录的字节数。

// 知识点（6.4.2 邻接表）
// 用数组下标代替指针。firstEdge 指向每个顶点的第一条出弧，弧的 next 串起同一顶点的其余出弧。
// 头插一条弧只改链头与新弧的 next，下标 2i 和 2i+1 用于常数时间查找反向弧。
int firstEdge[PLACE_COUNT];              // 邻接表的链头数组，每个顶点对应一项。
Edge edges[2 * ROAD_COUNT];              // 弧数组，每条物理道路占用两个位置。
bool lineInputConsumed = false;          // 记录菜单动作是否已通过 getline 消费行末。

void insertEdge(int index, int from, int to, int roadIndex) { // 把一条出弧插入指定顶点的邻接表。
    edges[index] = {to, firstEdge[from], roadIndex, 0, false}; // 新弧链接原表头，初始坡度为 0 且未封闭。
    firstEdge[from] = index;              // 把新弧设为该顶点的新表头。
}                                         // 结束出弧插入。

int reverseEdgeIndex(int index) {         // 由任一方向的下标定位同一道路的反向弧。
    return index % 2 == 0 ? index + 1 : index - 1; // 偶数正向加 1，奇数反向减 1。
}                                         // 结束反向弧定位。

void setRoadSlope(int roadIndex, double forwardSlopePercent) { // 同步设置同一道路的两个坡向。
    edges[2 * roadIndex].slopePercent = forwardSlopePercent;   // 偶数位置保存输入的正向坡度。
    edges[2 * roadIndex + 1].slopePercent = -forwardSlopePercent; // 奇数位置保存符号相反的坡度。
}                                         // 结束成对坡度设置。

void buildRoadMap() {                    // 将静态道路表转换成可遍历的邻接表。
    for (int& head : firstEdge) {        // 逐个访问顶点的链头，并通过引用写入。
        head = -1;                       // 初始化为空链，-1 表示没有出弧。
    }                                    // 所有顶点的链头初始化完成。
    for (int i = 0; i < ROAD_COUNT; ++i) { // 顺序遍历每条物理道路。
        const Road& road = ROADS[i];     // 读取该道路的配置，避免复制记录。
        insertEdge(2 * i, road.from, road.to, i); // 正向弧放在偶数位置。
        insertEdge(2 * i + 1, road.to, road.from, i); // 反向弧交换起终点，放在相邻奇数位置。
        setRoadSlope(i, road.slopePercent); // 写入这一对有向弧的初始坡度。
    }                                    // 所有道路均已转换为成对有向弧。
}                                         // 结束建图，总时间复杂度为 O(V+E)。

// 控制台输入与时间格式化。这里使用普通 C++ 流操作和整数运算。
int readNumber(const string& prompt, int minimum, int maximum) { // 读取处于指定范围内的菜单编号。
    int value;                            // 暂存尝试读入的整数。
    while (true) {                       // 输入错误时重复提示。
        cout << prompt;                   // 输出由调用处提供的提示。
        if (cin >> value && value >= minimum && value <= maximum) { // 先确认提取成功，再检查闭区间。
            return value;                 // 返回已通过检查的整数。
        }                                 // 未通过检查时继续判断失败原因。
        if (cin.eof()) {                   // 识别输入流已经结束。
            exit(0);                      // 输入终止时退出，避免反复提示。
        }                                 // 输入流仍可继续使用。
        cout << "输入无效，请输入 " << minimum << " 到 " << maximum << " 之间的数字。\n"; // 告知合法范围。
        cin.clear();                      // 清除格式错误触发的流失败标志。
        cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 丢弃当前无效输入行的剩余内容。
    }                                     // 开始下一轮读取。
}                                         // 结束整数输入函数。

int readPlace(const string& prompt) {     // 读取显示给用户的地点编号。
    return readNumber(prompt, 1, PLACE_COUNT) - 1; // 使用减 1 把编号转换为数组下标。
}                                         // 结束地点读取。

void waitForEnter() {                    // 暂停控制台，让用户先阅读本次操作结果。
    cout << "\n按回车返回菜单……";          // 提示下一步操作。
    if (!lineInputConsumed) {            // 若操作用 >> 读取，行尾通常尚未消费。
        cin.ignore(numeric_limits<streamsize>::max(), '\n'); // 清除旧行，避免误作本次回车。
    }                                     // getline 已消费行尾时跳过清除。
    lineInputConsumed = false;            // 为下一次菜单操作复位标志。
    cin.get();                            // 读取一个字符，正常交互时由回车提供。
}                                         // 结束暂停操作。

string durationText(int seconds) {       // 把秒数转换为可读的时、分、秒。
    if (seconds < 60) {                   // 处理不满一分钟的用时。
        return to_string(seconds) + " 秒"; // 直接拼接秒数和单位。
    }                                     // 其余情况至少有一分钟。
    int minutes = seconds / 60;          // 整除得到完整分钟数。
    string remainder = seconds % 60 == 0 ? "" : " " + to_string(seconds % 60) + " 秒"; // 仅在有余秒时生成秒数字符串。
    if (minutes < 60) {                   // 判断是否需要显示小时。
        return to_string(minutes) + " 分钟" + remainder; // 不满一小时，输出分钟与余秒。
    }                                     // 继续处理不少于一小时的用时。
    return to_string(minutes / 60) + " 小时 " + to_string(minutes % 60) + " 分钟" + remainder; // 把完整分钟数进一步拆为小时与余分。
}                                         // 结束用时格式化。

// 知识点（6.1.2 图的基本术语、6.6.2 最短路径）
// 距离、时间和平缓代价是三种可选的非负弧权。坡度系数是项目的演示参数，查询先过滤禁行弧，再按偏好取权。
double boundedFactor(double factor, double lower, double upper) { // 把速度修正系数限制在允许区间。
    if (factor < lower) return lower;    // 用正下限避免速度过低或为零。
    if (factor > upper) return upper;    // 限制下坡时的最高速度修正。
    return factor;                        // 系数在合法范围内，直接使用。
}                                         // 结束范围限制。

int edgeSeconds(const Edge& edge, TravelMode mode) { // 估算当前出行方式通过一条有向弧的秒数。
    double slope = edge.slopePercent / 100.0; // 将坡度百分数转成小数，如 5% 转成 0.05。
    double speed = mode == TravelMode::Bicycle // 根据所选方式使用对应的速度模型。
        ? 4.20 * boundedFactor(1 - 7 * slope, 0.25, 1.40) // 骑行平路基准为 4.20 米/秒，对坡度更敏感。
        : 1.25 * boundedFactor(1 - 3 * slope, 0.55, 1.30); // 步行平路基准为 1.25 米/秒。
    const Road& road = ROADS[edge.roadIndex]; // 使用弧所引用的原始距离和延迟。
    return static_cast<int>(ceil(road.distance / speed)) + road.delay; // 距离除以速度，向上取整后加预计延迟。
}                                         // 结束单弧时间计算。

bool canUseEdge(const Edge& edge, TravelMode mode, RoutePreference preference) { // 判断路段方向是否满足本次查询。
    if (edge.closed) {                    // 首先检查该方向是否被封闭。
        return false;                     // 所有出行方式均跳过这条弧。
    }                                     // 继续检查仍开放的弧。
    const Road& road = ROADS[edge.roadIndex]; // 读取该物理道路的类型和台阶信息。
    if (mode == TravelMode::Bicycle) {    // 骑行采用独立的通行条件。
        return road.mainRoad && !road.stairs; // 必须同时满足为大路且没有台阶。
    }                                     // 余下情况为步行。
    return preference != RoutePreference::Accessible || !road.stairs; // 步行仅在平缓偏好下避开台阶。
}                                         // 结束通行判断。

double edgeCost(const Edge& edge, TravelMode mode, RoutePreference preference) { // 取得当前偏好下的弧权。
    if (preference == RoutePreference::Time) { // 优化目标为预计用时。
        return edgeSeconds(edge, mode);    // 以该方向的预计秒数作为权重。
    }                                      // 继续处理与距离有关的偏好。
    const Road& road = ROADS[edge.roadIndex]; // 取出弧对应的物理道路。
    if (preference == RoutePreference::Accessible) { // 平缓偏好对坡度施加额外代价。
        double slope = edge.slopePercent / 100.0; // 把百分数转换为小数。
        double uphill = slope > 0 ? slope : 0; // 仅上坡会产生这一项额外惩罚。
        double penalty = mode == TravelMode::Bicycle ? 12.0 : 6.0; // 骑行的上坡惩罚系数更大。
        return road.distance * (1 + penalty * uphill + 2 * std::abs(slope)); // 双向均考虑坡度大小，上坡再加罚。
    }                                      // 平缓偏好的权重已返回。
    return road.distance;                  // 距离最短直接以米数作为权重。
}                                          // 结束弧权选择。

// 知识点（6.6.2 最短路径、6.4.2 邻接表）
// Dijkstra 每轮确定一个未确定的最小代价顶点，再用它的出弧尝试缩短已知路线。
// 弧权非负，选中的顶点可以确定最短代价。线性选点与邻接表遍历合计 O(V²+E)，额外数组占 O(V)。
void shortestPaths(int start, TravelMode mode, RoutePreference preference, // 接收起点、方式和优化目标。
                   double bestCost[], int previousEdge[]) { // 通过数组回传最优代价及其前驱弧下标。
    bool visited[PLACE_COUNT]{};           // 初始没有顶点的最短代价已确定。
    for (int i = 0; i < PLACE_COUNT; ++i) { // 按顶点下标初始化两张表。
        bestCost[i] = INF;                 // 暂时没有已知路径到当前顶点。
        previousEdge[i] = -1;             // 暂时没有指向当前顶点的前驱弧。
    }                                      // 所有顶点的初始代价和前驱均已设定。
    bestCost[start] = 0;                   // 从起点到自身的代价为零。

    for (int step = 0; step < PLACE_COUNT; ++step) { // 每轮最多确定一个顶点。
        int current = -1;                  // 还没选出本轮的候选顶点。
        for (int i = 0; i < PLACE_COUNT; ++i) { // 线性扫描所有顶点。
            if (!visited[i] && (current == -1 || bestCost[i] < bestCost[current])) { // 只比较未确定的顶点。
                current = i;               // 记录目前累计代价最小的候选顶点。
            }                              // 对该顶点的比较结束。
        }                                  // 本轮最小代价顶点选取完成。
        if (current == -1 || bestCost[current] == INF) { // 没有候选或其余顶点均不可达。
            break;                         // 提前结束最短路搜索。
        }                                  // 确认本轮选中的顶点可达。
        visited[current] = true;           // 将该顶点的最短代价标为已确定。
        for (int i = firstEdge[current]; i != -1; i = edges[i].next) { // 沿邻接表链访问该顶点的所有出弧。
            const Edge& edge = edges[i];  // 读取当前弧，避免复制结构体。
            if (!canUseEdge(edge, mode, preference)) { // 跳过本次查询中不可通行的方向。
                continue;                  // 继续检查同一起点的下一条出弧。
            }                              // 进入允许通行弧的松弛步骤。
            double candidate = bestCost[current] + edgeCost(edge, mode, preference); // 经此弧到达终点的候选代价。
            if (candidate < bestCost[edge.to]) { // 只有更短的候选路线才更新记录。
                bestCost[edge.to] = candidate; // 写入改进后的累计代价。
                previousEdge[edge.to] = i; // 记下前驱弧，便于还原实际路段及其方向。
            }                              // 当前弧的松弛结束。
        }                                  // 当前顶点所有出弧均已处理。
    }                                      // 进入下一轮选点，或在遍历完成后退出。
}                                          // 结束单源最短路计算。

// 知识点（3.3.2 顺序栈、6.6.2 最短路径）
// 从终点沿前驱弧倒推得到的是逆序。将弧压栈后再出栈，利用后进先出恢复行进顺序。
RouteResult findRoute(int start, int end, TravelMode mode, RoutePreference preference) { // 求解一段起点到终点的路径。
    double bestCost[PLACE_COUNT];         // 接收从起点到各顶点的累计最小代价。
    int previousEdge[PLACE_COUNT];        // 接收各顶点的前驱弧。
    shortestPaths(start, mode, preference, bestCost, previousEdge); // 用当前方式和偏好运行 Dijkstra。
    if (bestCost[end] == INF) {             // 终点仍为正无穷时没有可行路线。
        return {};                         // 返回默认结果，reachable 为 false。
    }                                      // 以下只处理可达的终点。

    RouteResult result;                   // 建立单段路线结果，距离和用时从零开始。
    result.reachable = true;              // 标记终点可达。
    int stack[PLACE_COUNT - 1];           // 用定长数组存放回溯过程中经过的弧。
    int count = 0;                        // 记录当前栈内弧数，也指向下一个可写下标。
    for (int place = end; place != start;) { // 从终点开始沿前驱回溯，直到回到起点。
        int index = previousEdge[place]; // 获取指向当前顶点的那条前驱弧。
        stack[count++] = index;          // 压入前驱弧后，将栈顶位置后移。
        place = edges[reverseEdgeIndex(index)].to; // 读取成对反向弧的终点，得到前驱顶点。
    }                                     // 回溯完成，栈内按从终点到起点的次序存放各弧。
    while (count > 0) {                    // 非空时持续弹出栈顶弧。
        int index = stack[--count];      // 先减栈内元素数，再取出原栈顶。
        const Edge& edge = edges[index]; // 获取这条实际通行方向的弧。
        result.edges[result.edgeCount++] = index; // 按起点到终点的顺序保存路径弧下标。
        result.distance += ROADS[edge.roadIndex].distance; // 累加物理路段长度。
        result.seconds += edgeSeconds(edge, mode); // 按正确的坡向累加预计用时。
    }                                     // 全部弧出栈后得到完整的正序路径。
    return result;                        // 返回可达标记、路径、距离和用时。
}                                         // 结束单段规划。

// 地点目录与检索
// 教材知识点：一维数组（4.4）、顺序查找（7.2.1）、串的模式匹配（4.3.3）。
// 地点按下标顺序扫描。名称的子串匹配由 std::string::find 提供。
void printPlaceDirectory() {  // 按类别列出所有地点。
    cout << "\n校园地点\n";  // 输出目录标题。
    const string groups[] = {"四个校门", "教学与学院", "宿舍区", "服务与餐饮", "文化与运动"};  // 指定分类的显示顺序。
    for (const string& group : groups) {  // 依次处理每个类别。
        cout << "\n【" << group << "】\n";  // 输出当前类别的标题。
        for (int i = 0; i < PLACE_COUNT; ++i) {  // 顺序检查所有地点。
            if (PLACE_GROUPS[i] == group) {  // 选择属于当前类别的地点。
                cout << "  " << (i + 1 < 10 ? "0" : "") << i + 1 << "  " << PLACE_NAMES[i] << '\n';  // 显示从 1 开始的两位编号和名称。
            }  // 结束当前地点的类别判断。
        }  // 完成当前类别的地点扫描。
    }  // 完成所有类别的输出。
}  // 结束目录输出。

void browsePlaces() {  // 显示地图规模和地点目录。
    cout << "\n当前示意图包含 " << PLACE_COUNT << " 个地点和 " << ROAD_COUNT << " 条室外道路。\n";  // 输出顶点数和物理道路数。
    printPlaceDirectory();  // 复用分类目录输出。
}  // 结束浏览地点。

void searchPlace() {  // 按名称子串或编号查找地点。
    cin.ignore(numeric_limits<streamsize>::max(), '\n');  // 丢弃上一次数字输入所在行的剩余字符。
    cout << "输入地点名称或编号：";  // 提示输入检索内容。
    string query;  // 保存名称片段或编号文本。
    getline(cin, query);  // 读取整行输入，以便保留中间的空格。
    lineInputConsumed = true;  // 告诉返回菜单函数，整行及其换行已经读完。
    if (query.empty()) {  // 检查是否直接输入了空行。
        cout << "没有输入搜索内容。\n";  // 提示用户无可检索内容。
        return;  // 结束本次检索。
    }  // 结束空输入处理。

    bool found = false;  // 记录是否输出过匹配地点。
    for (int i = 0; i < PLACE_COUNT; ++i) {  // 顺序扫描地点数组以找出所有匹配项。
        string id = to_string(i + 1);  // 把从 1 开始的编号转成可与输入比较的字符串。
        if (PLACE_NAMES[i].find(query) != string::npos || id == query) {  // 名称包含关键词或编号完全相同即匹配。
            cout << (i + 1 < 10 ? "0" : "") << i + 1 << "  " << PLACE_NAMES[i]  // 先输出地点编号和名称。
                 << "  ·  " << PLACE_GROUPS[i] << '\n';  // 再输出同一下标处保存的类别。
            found = true;  // 标记已经找到匹配项，并继续扫描。
        }  // 结束当前地点的匹配判断。
    }  // 完成地点数组扫描。
    if (!found) {  // 只有全表搜索无结果才提示未找到。
        cout << "没有找到匹配地点，请检查名称或编号。\n";  // 显示检索失败提示。
    }  // 结束未命中处理。
}  // 结束地点检索。

// 路线选项与途经停留
// 教材知识点：带权图（6.1）和最短路径（6.6.2）。偏好决定 Dijkstra 累加的弧权，
// 出行方式决定可通行的道路及其预计时间。停留时间用于汇总耗时。
RoutePreference choosePreference() {  // 将用户的数字选择转换成路线偏好。
    cout << "\n路线偏好\n1. 距离最短\n"  // 显示按路段距离优化的选项。
         << "2. 更省时间（考虑坡度和拥挤耗时）\n"  // 显示按预计时间优化的选项。
         << "3. 平缓好走（避开台阶，并为坡度增加代价）\n";  // 显示按坡度代价优化且避开台阶的选项。
    int choice = readNumber("请选择：", 1, 3);  // 读取菜单编号并限制在 1～3。
    if (choice == 2) {  // 处理更省时间选项。
        return RoutePreference::Time;  // 使用预计用时作为弧权。
    }  // 结束时间偏好判断。
    if (choice == 3) {  // 处理平缓好走选项。
        return RoutePreference::Accessible;  // 使用带坡度惩罚的弧权。
    }  // 结束平缓偏好判断。
    return RoutePreference::Distance;  // 剩余的选项 1 使用距离作为弧权。
}  // 结束路线偏好选择。

TravelMode chooseTravelMode() {  // 将用户的数字选择转换成出行方式。
    cout << "\n出行方式\n1. 步行\n2. 自行车（只走大路）\n";  // 显示两种方式和骑行约束。
    return readNumber("请选择：", 1, 2) == 2 ? TravelMode::Bicycle : TravelMode::Walk;  // 选 2 则骑行，选 1 则步行。
}  // 结束出行方式选择。

int stopMinutes(int place) {  // 按地点下标返回默认停留分钟数。
    if (place == 15 || place == 17 || place == 19) {  // 检查该地点是否为三处食堂之一。
        return 30;  // 食堂作为途经点时默认停留 30 分钟。
    }  // 结束食堂判断。
    return 0;  // 其他地点默认无停留时间。
}  // 结束停留时间查询。

// 自动安排途经顺序
// 教材知识点：递归与调用栈（第 3 章）、二维数组（4.4）、最短路径（6.6.2）。
// 先用 Dijkstra 计算关键点之间的有向代价，再按深度优先的方式递归枚举途经点排列。
struct StopOrderSearch {  // 保存一次自动排序所需的工作数据。
    double costs[MAX_CHECKPOINTS][MAX_CHECKPOINTS]{};  // 第 i 行第 j 列保存从关键点 i 到 j 的最短代价。
    bool used[MAX_STOPS]{};  // 标记各途经点是否已放进当前排列。
    int currentOrder[MAX_STOPS]{};  // 保存当前递归分支的关键点下标。
    int bestOrder[MAX_STOPS]{};  // 保存已找到的最佳途经顺序。
    double bestCost = INF;  // 初始尚无可行顺序，最优代价记为无穷大。
};  // 结束排序状态结构体定义。

// 各段代价非负，已经不优于最佳解的前缀无需继续枚举。
void enumerateStopOrders(StopOrderSearch& search, int stopCount, int depth,  // 传入搜索状态、途经点总数和已选数量。
                         int previous, double total) {  // previous 指当前所在关键点，total 指从起点到这里的累计代价。
    if (total >= search.bestCost) {  // 当前累计代价已经达到最优值或为无穷大。
        return;  // 剪掉当前分支，其后添加路段不会减少代价。
    }  // 结束剪枝条件判断。
    if (depth == stopCount) {  // 所有途经点都已选完，进入递归出口。
        double cost = total + search.costs[previous][stopCount + 1];  // 加上从最后一个关键点到终点的代价。
        if (cost < search.bestCost) {  // 判断完整路线是否比现有最优路线更好。
            search.bestCost = cost;  // 更新最小总代价。
            for (int i = 0; i < stopCount; ++i) {  // 逐项保存这次找到的顺序。
                search.bestOrder[i] = search.currentOrder[i];  // 把当前分支的顺序复制到最佳顺序。
            }  // 完成最佳顺序的记录。
        }  // 结束最优解更新判断。
        return;  // 叶子节点处理完成，返回上一层。
    }  // 结束递归出口分支。
    for (int i = 0; i < stopCount; ++i) {  // 尝试把每个候选途经点放在当前位置。
        if (!search.used[i]) {  // 只考虑当前排列中还未使用的点。
            int next = i + 1;  // 关键点下标 0 留给起点，途经点下标从 1 开始。
            search.used[i] = true;  // 标记该点已选，避免在下层重复使用。
            search.currentOrder[depth] = next;  // 将所选关键点放入当前排列。
            enumerateStopOrders(search, stopCount, depth + 1, next,  // 递归填写下一位置，当前所在点改为 next。
                                total + search.costs[previous][next]);  // 加入从上一关键点到所选点的有向代价。
            search.used[i] = false;  // 回溯时撤销选择，以便其他分支使用该点。
        }  // 结束当前候选点的尝试。
    }  // 完成当前位置的候选枚举。
}  // 返回上一层递归。

bool chooseStopOrder(int checkpoints[], int stopCount, TravelMode mode, RoutePreference preference) {  // 计算最佳途经顺序并写回关键点数组。
    StopOrderSearch search;  // 初始化代价矩阵、访问标记和当前最优结果。
    // 只需从起点和途经点出发。上、下坡不同，所以 D[i][j] 不能当成 D[j][i]。
    for (int i = 0; i <= stopCount; ++i) {  // 以起点和每个途经点分别作为源点。
        double costs[PLACE_COUNT];  // 接收源点到所有顶点的最短代价。
        int previousEdge[PLACE_COUNT];  // 接收 Dijkstra 的前驱弧信息，排序阶段只使用代价数组。
        shortestPaths(checkpoints[i], mode, preference, costs, previousEdge);  // 按当前模式、偏好和封路状态计算单源最短路径。
        for (int j = 1; j <= stopCount + 1; ++j) {  // 复制源点到各途经点及终点的代价。
            search.costs[i][j] = costs[checkpoints[j]];  // 把顶点下标对应的代价存入关键点矩阵。
        }  // 完成当前源点对应的一行代价。
    }  // 完成所有需要的源点计算。
    enumerateStopOrders(search, stopCount, 0, 0, 0);  // 从起点开始枚举，初始已选数量和累计代价均为 0。
    if (search.bestCost == INF) {  // 最小代价仍为无穷大，说明没有任何完整顺序可行。
        return false;  // 向调用方报告无法经过所有指定地点。
    }  // 结束不可达处理。
    int order[MAX_STOPS];  // 暂存最佳顺序对应的实际地点下标。
    for (int i = 0; i < stopCount; ++i) {  // 按最优排列依次读取原始地点。
        order[i] = checkpoints[search.bestOrder[i]];  // 将关键点下标映射为图的顶点下标。
    }  // 暂存完毕，避免写回时覆盖尚未读取的地点。
    for (int i = 0; i < stopCount; ++i) {  // 只调整数组中间的途经点。
        checkpoints[i + 1] = order[i];  // 保持起点和终点原位，写入最佳途经次序。
    }  // 完成最优顺序写回。
    return true;  // 向调用方报告已找到可行顺序。
}  // 结束自动排序。

// 坡度显示与串的表示（4.3）。此处将带符号的坡度转换为界面文字。
string slopeText(double slopePercent) {  // 生成一条有向弧的坡度描述。
    if (slopePercent == 0) {  // 坡度为 0 时无上坡或下坡方向。
        return "平路";  // 平路直接返回固定字样。
    }  // 结束平路判断。
    ostringstream label;  // 用字符串输出流拼接坡向和百分数。
    label << (slopePercent > 0 ? "上坡 " : "下坡 ") << std::abs(slopePercent) << '%';  // 以文字表示坡向，数值显示坡度的绝对值。
    return label.str();  // 将拼接结果返回为字符串。
}  // 结束坡度文字生成。

// ===== 路线查询与分段汇总 =====
// 教材知识点（第 3 版）
// 第 4.4.2 节 数组的顺序存储。检查点及各段结果按访问顺序存放在定长数组中。
// 第 7.2.1 节 顺序查找。逐项比对已经录入的途经点以检查重复。
// 第 6.6.2 节 最短路径。对相邻检查点分别调用 Dijkstra，累加各段距离和通行时间。
void planRoute() {  // 读取查询条件，规划各段路线并显示结果。
    printPlaceDirectory();  // 先列出地点及编号，便于输入起点、终点和途经点。
    int start = readPlace("\n起点编号：");  // 读取起点编号并转换为下标。
    int end = readPlace("终点编号：");  // 读取终点编号并转换为下标。
    TravelMode mode = chooseTravelMode();  // 选择步行或自行车。
    RoutePreference preference = choosePreference();  // 选择距离、时间或平缓作为优化目标。
    int stopCount = readNumber("途经地点数量（0–5）：", 0, 5);  // 本次最多允许五个途经点。

    int checkpoints[MAX_CHECKPOINTS]{};  // 顺序存储起点、至多五个途经点和终点。
    checkpoints[0] = start;  // 下标 0 固定存放起点。
    checkpoints[stopCount + 1] = end;  // 最后一个检查点固定存放终点。
    for (int position = 1; position <= stopCount;) {  // 按位置录入途经点，成功后才移动到下一格。
        int stop = readPlace("途经地点编号：");  // 读取当前待加入的地点下标。
        bool duplicate = false;  // 初始假定该地点还没有被录入。
        for (int i = 1; i < position; ++i) {  // 顺序扫描已经录入的途经点。
            if (checkpoints[i] == stop) {  // 检查是否存在相同地点下标。
                duplicate = true;  // 记录查重结果。
                break;  // 找到一次重复即可停止查找。
            }  // 结束重复地点判断。
        }  // 结束已录入途经点的扫描。
        if (stop == start || stop == end || duplicate) {  // 拒绝起点、终点或已经录过的地点。
            cout << "途经地点不能和起终点相同，也不能重复。\n";  // 提示用户重新选择。
            continue;  // 保留当前录入位置，重新尝试。
        }  // 结束输入有效性判断。
        checkpoints[position++] = stop;  // 保存有效地点，并推进录入位置。
    }  // 结束全部途经点录入。

    if (stopCount > 1) {  // 至少有两个途经点才需要选择排序方式。
        cout << "\n1. 按输入顺序前往\n2. 自动安排途经顺序\n";  // 列出固定顺序与自动排序两种方式。
        int choice = readNumber("请选择：", 1, 2);  // 读取排序方式编号。
        if (choice == 2 && !chooseStopOrder(checkpoints, stopCount, mode, preference)) {  // 选自动排序时尝试重新排列途经点。
            cout << "当前出行方式和道路状态下无法经过所有途经地点。\n";  // 无有效顺序时说明当前条件下不可达。
            return;  // 停止本次路线规划。
        }  // 结束自动排序失败处理。
    }  // 结束途经点排序选项。

    RouteResult segments[MAX_STOPS + 1];  // k 个途经点将路线拆分为 k+1 段。
    int totalDistance = 0;  // 总距离从 0 米开始累计。
    int totalSeconds = 0;  // 总通行时间从 0 秒开始累计。
    for (int i = 0; i <= stopCount; ++i) {  // 按检查点的访问顺序规划各段。
        RouteResult& segment = segments[i];  // 通过引用直接填写当前分段结果。
        segment = findRoute(checkpoints[i], checkpoints[i + 1], mode, preference);  // 计算相邻检查点间的最优路径。
        if (!segment.reachable) {  // 任一分段不可达时整条路线失败。
            cout << "\n没有可通行路线：" << PLACE_NAMES[checkpoints[i]]  // 输出无法到达的分段起点。
                 << " → " << PLACE_NAMES[checkpoints[i + 1]] << "。";  // 接着输出该段终点。
            if (mode == TravelMode::Bicycle) {  // 骑行不可达时给出通行条件。
                cout << "自行车只能走未封闭的大路。";  // 说明自行车仅能使用未封闭的大路。
            }  // 结束骑行提示。
            cout << '\n';  // 换行结束这条提示。
            return;  // 停止查询并返回菜单流程。
        }  // 结束不可达处理。
        totalDistance += segment.distance;  // 累加当前分段的实际距离。
        totalSeconds += segment.seconds;  // 累加当前分段的通行用时。
    }  // 结束分段求解与累计。

    int dwellMinutes = 0;  // 停留时间按分钟单独统计。
    for (int i = 1; i <= stopCount; ++i) {  // 只统计途经点的停留时间。
        dwellMinutes += stopMinutes(checkpoints[i]);  // 读取并累加这个途经点的停留分钟数。
    }  // 结束停留时间统计。
    cout << "\n路线已生成\n";  // 提示路线规划成功。
    cout << "出行方式：" << (mode == TravelMode::Bicycle ? "自行车" : "步行") << '\n';  // 显示本次采用的出行方式。
    if (preference == RoutePreference::Distance) {  // 判断本次是否优化距离。
        cout << "路线偏好：距离最短\n";  // 显示距离最短偏好。
    } else if (preference == RoutePreference::Time) {  // 判断本次是否优化用时。
        cout << "路线偏好：更省时间\n";  // 显示更省时间偏好。
    } else {  // 剩余的是平缓好走偏好。
        cout << "路线偏好：平缓好走\n";  // 显示平缓好走偏好。
    }  // 结束路线偏好输出。
    cout << "途经顺序：";  // 开始输出途经点访问顺序。
    for (int i = 1; i <= stopCount; ++i) {  // 依次遍历途经点。
        cout << PLACE_NAMES[checkpoints[i]];  // 用地点下标查地点名称。
        if (i < stopCount) {  // 尚有下一站时才输出连接符。
            cout << " → ";  // 用箭头连接前后两个途经点。
        }  // 结束连接符判断。
    }  // 结束途经顺序输出。
    if (stopCount == 0) {  // 检查是否未设置途经点。
        cout << "无";  // 显示途经点为空。
    }  // 结束零途经点处理。
    cout << "\n总距离：" << totalDistance << " 米\n";  // 输出全程距离，单位为米。
    cout << (mode == TravelMode::Bicycle ? "预计骑行：" : "预计步行：") << durationText(totalSeconds) << '\n';  // 按出行方式显示全程通行用时。
    cout << "预计总耗时：" << durationText(totalSeconds + dwellMinutes * 60)  // 将停留分钟数换算成秒并与通行时间相加。
         << "（含途经点停留 " << dwellMinutes << " 分钟）\n";  // 同时注明总耗时中的停留时间。
    cout << "\n路线说明\n";  // 开始输出逐段路线。
    for (int i = 0; i <= stopCount; ++i) {  // 顺序显示每段查询结果。
        const RouteResult& segment = segments[i];  // 用只读引用读取当前分段。
        cout << i + 1 << ". " << PLACE_NAMES[checkpoints[i]];  // 先显示段号和该段起点。
        for (int j = 0; j < segment.edgeCount; ++j) {  // 按路径顺序遍历该段经过的弧。
            const Edge& edge = edges[segment.edges[j]];  // 通过弧下标取得弧记录。
            cout << " → " << PLACE_NAMES[edge.to];  // 输出当前弧指向的下一个地点。
            if (edge.slopePercent != 0) {  // 有坡度时补充坡向和百分比。
                cout << "（" << slopeText(edge.slopePercent) << "）";  // 显示本次通行方向对应的坡度。
            }  // 结束坡度说明。
        }  // 结束当前段的弧遍历。
        cout << "，约 " << segment.distance << " 米，" << durationText(segment.seconds) << '\n';  // 在分段末尾显示该段距离和时间。
    }  // 结束分段结果输出。
}  // 结束路线规划函数。

// ===== 道路状态查询与修改 =====
// 教材知识点（第 3 版）
// 第 4.4.2 节 数组的顺序存储。道路下标 i 对应弧数组中的 2*i 和 2*i+1。
// 第 6.4.2 节 邻接表。坡度和封路均作用于弧属性，顶点与弧之间的链式关系仍可沿用。
// 第 7.2.1 节 顺序查找。恢复通行前逐项检查弧数组中是否有封闭记录。
void showRoads() {  // 列出路段编号、类型和两个方向的当前状态。
    cout << "\n道路列表（坡度为演示数据）\n";  // 标明道路坡度为演示数据。
    for (int i = 0; i < ROAD_COUNT; ++i) {  // 顺序遍历物理道路数组。
        const Road& road = ROADS[i];  // 取得当前道路的基本信息。
        const Edge& forward = edges[2 * i];  // 偶数下标对应道路记录中的正向弧。
        const Edge& backward = edges[2 * i + 1];  // 相邻奇数下标对应反向弧。
        cout << (i + 1 < 10 ? "0" : "") << i + 1 << ". "  // 显示从 1 开始的道路编号，个位数补 0。
             << PLACE_NAMES[road.from] << " ↔ " << PLACE_NAMES[road.to]  // 显示道路连接的两个地点。
             << "（" << road.distance << " 米，" << (road.mainRoad ? "大路" : "小路") << "）";  // 显示距离和大路、小路分类。
        if (road.stairs) {  // 检查该路段是否有台阶。
            cout << " [台阶]";  // 有台阶时追加标记。
        }  // 结束台阶标记判断。
        cout << "  正向：" << slopeText(forward.slopePercent)  // 显示正向弧的坡度。
             << (forward.closed ? " [已封闭]" : "")  // 正向弧已封闭时追加状态标记。
             << "  反向：" << slopeText(backward.slopePercent)  // 显示反向弧的坡度。
             << (backward.closed ? " [已封闭]" : "") << '\n';  // 反向弧已封闭时追加状态标记并换行。
    }  // 结束道路列表遍历。
}  // 结束道路列表函数。

void changeSlope() {  // 修改一条物理道路的正向坡度。
    showRoads();  // 先展示道路列表供用户选择。
    int index = readNumber("\n输入要设置坡度的道路编号：", 1, ROAD_COUNT) - 1;  // 读取从 1 开始的编号并换算为数组下标。
    const Road& road = ROADS[index];  // 取得所选道路，以便给出方向提示。
    cin.ignore(numeric_limits<streamsize>::max(), '\n');  // 丢弃道路编号输入后留在缓冲区中的当前行余量。
    cout << "设置正向 [" << PLACE_NAMES[road.from] << " → " << PLACE_NAMES[road.to]  // 提示本次所填坡度对应的正向。
         << "] 的坡度。正数为上坡，负数为下坡，0 为平路，反向自动取相反值。\n";  // 说明坡度符号以及反向坡度的换算规则。
    while (true) {  // 坡度不合法时循环要求重新输入。
        cout << "输入 -30 到 30 的坡度百分数（例如 4.5）：";  // 提示可输入的百分数范围。
        string input;  // 保存用户输入的整行文本。
        if (!getline(cin, input)) {  // 按行读取，检查是否读到有效输入行。
            exit(0);  // 读取失败时退出程序。
        }  // 结束读行失败处理。
        istringstream value(input);  // 用字符串流解析这行文字。
        double percent;  // 保存解析出的坡度百分数。
        if (value >> percent) {  // 尝试读取一个浮点数。
            value >> ws;  // 跳过数字后的空白字符。
            if (value.eof() && isfinite(percent) && std::abs(percent) <= MAX_SLOPE_PERCENT) {  // 只接受单个有限数值，以及规定范围内的坡度。
                setRoadSlope(index, percent);  // 同时更新正向和反向坡度，两方向互为相反数。
                lineInputConsumed = true;  // 标记本行已经读完，供返回菜单时使用。
                cout << "坡度已更新。正向：" << slopeText(edges[2 * index].slopePercent)  // 显示正向弧更新后的坡度。
                     << "，反向：" << slopeText(edges[2 * index + 1].slopePercent) << "。\n";  // 同时显示反向弧更新后的坡度。
                return;  // 更新成功后结束设置。
            }  // 结束坡度合法性检查。
        }  // 结束数字解析判断。
        cout << "请输入有效坡度。\n";  // 输入未通过检查时提示重填。
    }  // 结束坡度输入循环。
}  // 结束坡度设置函数。

void changeRoadState(bool close) {  // 根据参数封闭或恢复指定方向。
    if (!close) {  // 恢复道路时先检查是否存在封闭路段。
        bool anyClosed = false;  // 初始假定当前没有封闭弧。
        for (const Edge& edge : edges) {  // 顺序检查每一条有向弧。
            if (edge.closed) {  // 检查这条弧是否处于封闭状态。
                anyClosed = true;  // 找到已封闭弧，记录仍有道路需要恢复。
                break;  // 确认存在封闭弧后即可停止扫描。
            }  // 结束单条弧的封闭判断。
        }  // 结束封闭状态扫描。
        if (!anyClosed) {  // 所有弧均可通行时结束恢复操作。
            cout << "\n当前没有封闭道路。\n";  // 告知用户当前没有要恢复的道路。
            return;  // 返回菜单流程。
        }  // 结束无封闭道路的处理。
        cout << "\n1. 恢复指定道路\n2. 恢复全部道路\n";  // 列出恢复指定道路和恢复全部道路两种方式。
        if (readNumber("请选择：", 1, 2) == 2) {  // 选择全部恢复时进入批量处理。
            for (Edge& edge : edges) {  // 逐条访问可修改的弧记录。
                edge.closed = false;  // 清除当前弧的封闭标记。
            }  // 结束全部弧的恢复循环。
            cout << "所有道路均已恢复通行。\n";  // 告知用户已批量恢复通行。
            return;  // 批量恢复后结束本次操作。
        }  // 结束全部恢复分支。
    }  // 结束恢复方式选择，接下来处理指定道路。

    showRoads();  // 列出可供选择的道路编号和状态。
    int index = readNumber(close ? "\n输入要临时封闭的道路编号：" : "\n输入要恢复的道路编号：",  // 根据封闭或恢复生成对应的输入提示。
                           1, ROAD_COUNT) - 1;  // 校验道路编号范围并折算成数组下标。
    const Road& road = ROADS[index];  // 取得所选道路的端点信息。
    cout << "1. 双向\n2. " << PLACE_NAMES[road.from] << " → " << PLACE_NAMES[road.to]  // 显示双向与正向两个选项。
         << "\n3. " << PLACE_NAMES[road.to] << " → " << PLACE_NAMES[road.from] << '\n';  // 换行列出反向选项。
    int direction = readNumber("请选择操作方向：", 1, 3);  // 读取用户选择的操作方向。
    if (direction != 3) {  // 双向或正向操作时更新正向弧。
        edges[2 * index].closed = close;  // 把正向弧设置为封闭或可通行。
    }  // 结束正向弧更新。
    if (direction != 2) {  // 双向或反向操作时更新反向弧。
        edges[2 * index + 1].closed = close;  // 把反向弧设置为封闭或可通行。
    }  // 结束反向弧更新。
    cout << (close ? "已封闭所选方向，下一次查询将避开。" : "所选方向已恢复通行。") << '\n';  // 提示状态更新结果，下次寻路会读取新状态。
}  // 结束道路状态修改函数。

// ===== 控制台菜单与程序入口 =====
// 程序结构。用菜单循环与 switch 分派功能，通过函数调用组织各模块。
// 进入菜单前按第 6.4.2 节的邻接表模型建立路网。字符编码设置属于控制台输入输出。
void showMenu() {  // 输出控制台主菜单。
    cout << "\n============================================================\n";  // 绘制菜单上分隔线。
    cout << "  河海大学校园步行与自行车导航\n";  // 显示系统名称。
    cout << "============================================================\n";  // 绘制标题下分隔线。
    cout << "1. 浏览地点\n";  // 显示浏览地点入口。
    cout << "2. 查找地点\n";  // 显示名称或编号查询入口。
    cout << "3. 查询路线\n";  // 显示路线规划入口。
    cout << "4. 临时封闭道路\n";  // 显示临时封路入口。
    cout << "5. 恢复道路通行\n";  // 显示恢复通行入口。
    cout << "6. 设置道路坡度\n";  // 显示坡度设置入口。
    cout << "0. 退出\n";  // 显示程序退出选项。
}  // 结束菜单显示函数。

int main() {  // 程序从这里启动。
#ifdef _WIN32  // 仅在 Windows 编译时启用下方两条编码设置。
    SetConsoleOutputCP(CP_UTF8);  // 将控制台输出代码页改为 UTF-8，以便显示中文。
    SetConsoleCP(CP_UTF8);  // 将控制台输入代码页改为 UTF-8，以便读取中文。
#endif  // 结束 Windows 专用设置。
    setlocale(LC_ALL, "");  // 按系统环境初始化 C 运行库的区域设置。
    buildRoadMap();  // 在第一次查询前建好邻接表。

    while (true) {  // 每处理完一项功能后返回主菜单。
        showMenu();  // 在每轮开始时显示可用操作。
        int choice = readNumber("\n请选择功能：", 0, 6);  // 读取并验证操作编号。
        if (choice == 0) {  // 用户选择 0 时进入退出流程。
            cout << "已退出校园导航。\n";  // 输出退出提示。
            return 0;  // 正常结束程序，返回状态码 0。
        }  // 结束退出判断。
        switch (choice) {  // 根据功能编号调用对应函数。
            case 1: browsePlaces(); break;  // 列出地点并结束此分支。
            case 2: searchPlace(); break;  // 查询地点并结束此分支。
            case 3: planRoute(); break;  // 规划路线并结束此分支。
            case 4: changeRoadState(true); break;  // 把选定方向设置为封闭。
            case 5: changeRoadState(false); break;  // 恢复选定方向或全部道路。
            case 6: changeSlope(); break;  // 设置道路坡度并联动反向。
        }  // 结束功能分派。
        waitForEnter();  // 等待用户阅读结果后按回车继续。
    }  // 结束本轮菜单处理。
}  // 结束程序入口。
