#include <algorithm>
#include <array>
#include <clocale>
#include <iostream>
#include <limits>
#include <set>
#include <string>
#include <vector>

#ifdef _WIN32
#define NOMINMAX
#include <windows.h>
#endif

using namespace std;

struct Road {
    int from;
    int to;
    int distance;
    int delay = 0;
    bool stairs = false;
};

struct Edge {
    int to;
    int roadIndex;
};

struct RouteResult {
    bool reachable = false;
    vector<int> places;
    int distance = 0;
    int seconds = 0;
    int cost = 0;
};

enum class RoutePreference {
    Distance,
    Time,
    Accessible
};

constexpr int PLACE_COUNT = 25;
constexpr int INF = numeric_limits<int>::max() / 4;

const array<string, PLACE_COUNT> PLACE_NAMES = {
    "北门", "西门", "东门", "南门", "图书馆",
    "公共教学楼", "学生服务中心", "行政楼", "人工智能与自动化学院楼", "信息科学与工程学院",
    "水土保持与应急管理学院", "经济与金融学院", "未来技术学院", "明义书院与国际交流中心", "学生宿舍一区",
    "一食堂", "学生宿舍二区", "二食堂", "学生宿舍三区", "三食堂",
    "体育运动区", "校医院", "机电学院与工程训练中心", "新能源与材料学院", "展览馆、音乐厅与剧场"
};

const array<string, PLACE_COUNT> PLACE_GROUPS = {
    "四个校门", "四个校门", "四个校门", "四个校门", "教学与学院",
    "教学与学院", "服务与餐饮", "教学与学院", "教学与学院", "教学与学院",
    "教学与学院", "教学与学院", "教学与学院", "文化与运动", "宿舍区",
    "服务与餐饮", "宿舍区", "服务与餐饮", "宿舍区", "服务与餐饮",
    "文化与运动", "服务与餐饮", "教学与学院", "教学与学院", "文化与运动"
};

const vector<Road> ROADS = {
    {0, 5, 180}, {0, 11, 240}, {0, 16, 300},
    {1, 15, 160, 0, true}, {1, 14, 220}, {1, 8, 320, 90, true},
    {2, 17, 230}, {2, 18, 180}, {2, 21, 100},
    {3, 20, 340}, {3, 22, 210}, {3, 23, 420},
    {5, 4, 120}, {5, 11, 150}, {5, 24, 190}, {5, 8, 260},
    {4, 6, 110}, {4, 7, 155}, {4, 24, 200},
    {6, 7, 145}, {6, 16, 220}, {6, 17, 190}, {6, 24, 130},
    {7, 9, 290}, {7, 18, 320}, {7, 22, 210}, {7, 24, 130},
    {8, 9, 150}, {8, 12, 210}, {8, 15, 190},
    {9, 10, 150}, {9, 14, 210},
    {10, 20, 160}, {10, 22, 410},
    {12, 13, 150}, {12, 8, 200}, {13, 14, 250}, {13, 15, 180},
    {14, 20, 160}, {16, 17, 170}, {17, 18, 220},
    {18, 19, 170}, {18, 21, 130}, {19, 23, 210},
    {20, 22, 520}, {22, 23, 160}, {22, 24, 190},
    {4, 8, 235}, {6, 21, 300}, {7, 3, 240}, {12, 11, 225}
};

vector<vector<Edge>> buildRoadMap() {
    vector<vector<Edge>> map(PLACE_COUNT);
    for (int i = 0; i < static_cast<int>(ROADS.size()); ++i) {
        const Road& road = ROADS[i];
        map[road.from].push_back({road.to, i});
        map[road.to].push_back({road.from, i});
    }
    return map;
}

const vector<vector<Edge>> ROAD_MAP = buildRoadMap();
set<int> closedRoads;
bool lineInputConsumed = false;

int readNumber(const string& prompt, int minimum, int maximum) {
    int value;
    while (true) {
        cout << prompt;
        if (cin >> value && value >= minimum && value <= maximum) {
            return value;
        }
        cout << "输入无效，请输入 " << minimum << " 到 " << maximum << " 之间的数字。\n";
        cin.clear();
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
    }
}

int readPlace(const string& prompt) {
    return readNumber(prompt, 1, PLACE_COUNT) - 1;
}

void waitForEnter() {
    cout << "\n按回车返回菜单……";
    if (!lineInputConsumed) {
        cin.ignore(numeric_limits<streamsize>::max(), '\n');
    }
    lineInputConsumed = false;
    cin.get();
}

string durationText(int seconds) {
    if (seconds < 60) {
        return to_string(seconds) + " 秒";
    }
    int minutes = (seconds + 59) / 60;
    if (minutes < 60) {
        return to_string(minutes) + " 分钟";
    }
    return to_string(minutes / 60) + " 小时 " + to_string(minutes % 60) + " 分钟";
}

int roadSeconds(const Road& road) {
    return (road.distance * 5 + 5) / 6 + road.delay;
}

int edgeCost(const Road& road, RoutePreference preference) {
    if (preference == RoutePreference::Time) {
        return roadSeconds(road);
    }
    return road.distance;
}

RouteResult findRoute(int start, int end, RoutePreference preference) {
    array<int, PLACE_COUNT> bestCost;
    array<int, PLACE_COUNT> previous;
    array<bool, PLACE_COUNT> visited{};
    bestCost.fill(INF);
    previous.fill(-1);
    bestCost[start] = 0;

    for (int step = 0; step < PLACE_COUNT; ++step) {
        int current = -1;
        for (int i = 0; i < PLACE_COUNT; ++i) {
            if (!visited[i] && (current == -1 || bestCost[i] < bestCost[current])) {
                current = i;
            }
        }
        if (current == -1 || bestCost[current] == INF) {
            break;
        }
        visited[current] = true;
        if (current == end) {
            break;
        }

        for (const Edge& edge : ROAD_MAP[current]) {
            const Road& road = ROADS[edge.roadIndex];
            if (closedRoads.count(edge.roadIndex) != 0) {
                continue;
            }
            if (preference == RoutePreference::Accessible && road.stairs) {
                continue;
            }
            int candidate = bestCost[current] + edgeCost(road, preference);
            if (candidate < bestCost[edge.to]) {
                bestCost[edge.to] = candidate;
                previous[edge.to] = current;
            }
        }
    }

    if (bestCost[end] == INF) {
        return {};
    }

    RouteResult result;
    result.reachable = true;
    result.cost = bestCost[end];
    for (int place = end; place != -1; place = previous[place]) {
        result.places.push_back(place);
    }
    reverse(result.places.begin(), result.places.end());
    for (size_t i = 0; i + 1 < result.places.size(); ++i) {
        for (const Edge& edge : ROAD_MAP[result.places[i]]) {
            if (edge.to == result.places[i + 1]) {
                result.distance += ROADS[edge.roadIndex].distance;
                result.seconds += roadSeconds(ROADS[edge.roadIndex]);
                break;
            }
        }
    }
    return result;
}

void printPlaceDirectory() {
    cout << "\n校园地点\n";
    const array<string, 5> groups = {"四个校门", "教学与学院", "宿舍区", "服务与餐饮", "文化与运动"};
    for (const string& group : groups) {
        cout << "\n【" << group << "】\n";
        for (int i = 0; i < PLACE_COUNT; ++i) {
            if (PLACE_GROUPS[i] == group) {
                cout << "  " << (i + 1 < 10 ? "0" : "") << i + 1 << "  " << PLACE_NAMES[i] << '\n';
            }
        }
    }
}

void browsePlaces() {
    cout << "\n当前示意图包含 " << PLACE_COUNT << " 个地点和 " << ROADS.size() << " 条步行道路。\n";
    printPlaceDirectory();
}

void searchPlace() {
    cin.ignore(numeric_limits<streamsize>::max(), '\n');
    cout << "输入地点名称或编号：";
    string query;
    getline(cin, query);
    lineInputConsumed = true;
    if (query.empty()) {
        cout << "没有输入搜索内容。\n";
        return;
    }

    bool found = false;
    for (int i = 0; i < PLACE_COUNT; ++i) {
        string id = to_string(i + 1);
        if (PLACE_NAMES[i].find(query) != string::npos || id == query) {
            cout << (i + 1 < 10 ? "0" : "") << i + 1 << "  " << PLACE_NAMES[i]
                 << "  ·  " << PLACE_GROUPS[i] << '\n';
            found = true;
        }
    }
    if (!found) {
        cout << "没有找到匹配地点，请检查名称或编号。\n";
    }
}

RoutePreference choosePreference() {
    cout << "\n路线偏好\n1. 少走路（优先短距离）\n"
         << "2. 更省时间（考虑拥挤路段耗时）\n"
         << "3. 平缓好走（避开台阶路段）\n";
    int choice = readNumber("请选择：", 1, 3);
    if (choice == 2) {
        return RoutePreference::Time;
    }
    if (choice == 3) {
        return RoutePreference::Accessible;
    }
    return RoutePreference::Distance;
}

int stopMinutes(int place) {
    if (place == 15 || place == 17 || place == 19) {
        return 30;
    }
    return 0;
}

vector<int> chooseStopOrder(int start, int end, const vector<int>& stops, RoutePreference preference) {
    vector<int> order = stops;
    sort(order.begin(), order.end());
    vector<int> bestOrder;
    int bestCost = INF;
    do {
        int current = start;
        int total = 0;
        bool reachable = true;
        for (int stop : order) {
            RouteResult segment = findRoute(current, stop, preference);
            if (!segment.reachable || total > INF - segment.cost) {
                reachable = false;
                break;
            }
            total += segment.cost;
            current = stop;
        }
        if (reachable) {
            RouteResult last = findRoute(current, end, preference);
            if (last.reachable && total + last.cost < bestCost) {
                bestCost = total + last.cost;
                bestOrder = order;
            }
        }
    } while (next_permutation(order.begin(), order.end()));
    return bestOrder;
}

void planRoute() {
    printPlaceDirectory();
    int start = readPlace("\n起点编号：");
    int end = readPlace("终点编号：");
    RoutePreference preference = choosePreference();
    int stopCount = readNumber("途经地点数量（0–5）：", 0, 5);

    vector<int> stops;
    while (static_cast<int>(stops.size()) < stopCount) {
        int stop = readPlace("途经地点编号：");
        if (stop == start || stop == end || find(stops.begin(), stops.end(), stop) != stops.end()) {
            cout << "途经地点不能和起终点相同，也不能重复。\n";
            continue;
        }
        stops.push_back(stop);
    }

    vector<int> visitOrder = stops;
    if (stops.size() > 1) {
        cout << "\n1. 按输入顺序前往\n2. 自动安排途经顺序\n";
        int choice = readNumber("请选择：", 1, 2);
        if (choice == 2) {
            visitOrder = chooseStopOrder(start, end, stops, preference);
            if (visitOrder.empty()) {
                cout << "当前道路状态下无法经过所有途经地点。\n";
                return;
            }
        }
    }

    vector<int> checkpoints = {start};
    checkpoints.insert(checkpoints.end(), visitOrder.begin(), visitOrder.end());
    checkpoints.push_back(end);
    vector<RouteResult> segments;
    RouteResult fullRoute;
    fullRoute.reachable = true;
    for (size_t i = 0; i + 1 < checkpoints.size(); ++i) {
        RouteResult segment = findRoute(checkpoints[i], checkpoints[i + 1], preference);
        if (!segment.reachable) {
            cout << "\n当前道路状态下无法到达「" << PLACE_NAMES[checkpoints[i + 1]]
                 << "」。请恢复部分道路后重试。\n";
            return;
        }
        segments.push_back(segment);
        fullRoute.distance += segment.distance;
        fullRoute.seconds += segment.seconds;
        if (!fullRoute.places.empty()) {
            fullRoute.places.pop_back();
        }
        fullRoute.places.insert(fullRoute.places.end(), segment.places.begin(), segment.places.end());
    }

    int dwellMinutes = 0;
    for (int stop : visitOrder) {
        dwellMinutes += stopMinutes(stop);
    }
    cout << "\n路线已生成\n";
    if (preference == RoutePreference::Distance) {
        cout << "路线偏好：少走路\n";
    } else if (preference == RoutePreference::Time) {
        cout << "路线偏好：更省时间\n";
    } else {
        cout << "路线偏好：平缓好走\n";
    }
    cout << "途经顺序：";
    for (size_t i = 0; i < visitOrder.size(); ++i) {
        cout << PLACE_NAMES[visitOrder[i]];
        if (i + 1 < visitOrder.size()) {
            cout << " → ";
        }
    }
    if (visitOrder.empty()) {
        cout << "无";
    }
    cout << "\n总距离：" << fullRoute.distance << " 米\n";
    cout << "预计步行：" << durationText(fullRoute.seconds) << '\n';
    cout << "预计总耗时：" << durationText(fullRoute.seconds + dwellMinutes * 60)
         << "（含途经点停留 " << dwellMinutes << " 分钟）\n";
    cout << "\n路线说明\n";
    for (size_t i = 0; i < segments.size(); ++i) {
        cout << i + 1 << ". ";
        for (size_t j = 0; j < segments[i].places.size(); ++j) {
            cout << PLACE_NAMES[segments[i].places[j]];
            if (j + 1 < segments[i].places.size()) {
                cout << " → ";
            }
        }
        cout << "，约 " << segments[i].distance << " 米，" << durationText(segments[i].seconds) << '\n';
    }
}

void showRoads() {
    cout << "\n步行道路\n";
    for (size_t i = 0; i < ROADS.size(); ++i) {
        const Road& road = ROADS[i];
        cout << (i + 1 < 10 ? "0" : "") << i + 1 << ". "
             << PLACE_NAMES[road.from] << " — " << PLACE_NAMES[road.to]
             << "（" << road.distance << " 米）";
        if (road.stairs) {
            cout << " [台阶]";
        }
        if (closedRoads.count(static_cast<int>(i)) != 0) {
            cout << " [临时封闭]";
        }
        cout << '\n';
    }
}

void changeRoadState(bool close) {
    showRoads();
    if (close) {
        int number = readNumber("\n输入要临时封闭的道路编号：", 1, static_cast<int>(ROADS.size()));
        if (closedRoads.insert(number - 1).second) {
            cout << "道路已设置为临时封闭。下一次查询会避开这条路。\n";
        } else {
            cout << "这条道路已经封闭。\n";
        }
        return;
    }

    if (closedRoads.empty()) {
        cout << "\n当前没有封闭道路。\n";
        return;
    }
    cout << "\n1. 恢复指定道路\n2. 恢复全部道路\n";
    int choice = readNumber("请选择：", 1, 2);
    if (choice == 2) {
        closedRoads.clear();
        cout << "所有道路均已恢复通行。\n";
        return;
    }
    int number = readNumber("输入要恢复的道路编号：", 1, static_cast<int>(ROADS.size()));
    if (closedRoads.erase(number - 1) != 0) {
        cout << "道路已恢复通行。\n";
    } else {
        cout << "这条道路当前未封闭。\n";
    }
}

void showMenu() {
    cout << "\n============================================================\n";
    cout << "  河海大学校园步行导航\n";
    cout << "============================================================\n";
    cout << "1. 浏览地点\n";
    cout << "2. 查找地点\n";
    cout << "3. 查询路线\n";
    cout << "4. 临时封闭道路\n";
    cout << "5. 恢复道路通行\n";
    cout << "0. 退出\n";
}

int main() {
#ifdef _WIN32
    SetConsoleOutputCP(CP_UTF8);
    SetConsoleCP(CP_UTF8);
#endif
    setlocale(LC_ALL, "");

    while (true) {
        showMenu();
        int choice = readNumber("\n请选择功能：", 0, 5);
        if (choice == 0) {
            cout << "已退出校园导航。\n";
            return 0;
        }
        switch (choice) {
            case 1: browsePlaces(); break;
            case 2: searchPlace(); break;
            case 3: planRoute(); break;
            case 4: changeRoadState(true); break;
            case 5: changeRoadState(false); break;
        }
        waitForEnter();
    }
}
