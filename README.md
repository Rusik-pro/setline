# Setline

Локальный прототип с тёмным интерфейсом для планирования тренировок и ведения истории. В режиме демонстрации используется один дневник.

## Запуск в Windows

Откройте папку проекта в IntelliJ IDEA. Запустите Docker Desktop и в терминале проекта выполните:

```powershell
docker compose up -d --build --wait
```

Откройте [http://localhost:8080](http://localhost:8080). Кнопка «Заполнить пример» подставит упражнения в форму. Сохраните план, откройте «Результат» и внесите фактические показатели. Завершённая тренировка появится на вкладке «История».

```powershell
docker compose ps
docker compose down
```

`down` останавливает приложение. Записи хранятся в именованном томе `fitness-data` и остаются после повторного запуска. Если порт 8080 занят, перед запуском укажите другой через `$env:FITNESS_PORT = '8082'` и откройте соответствующий адрес.

## Запуск в Kubernetes

Понадобятся запущенный Docker Desktop, `kubectl` и [kind](https://kind.sigs.k8s.io/docs/user/quick-start/#installation). Выполните в папке проекта:

```powershell
kind create cluster --name setline --wait 120s
docker build --provenance=false -t setline:local .
kind load docker-image setline:local --name setline
kubectl --context kind-setline apply -k k8s
kubectl --context kind-setline -n setline rollout status statefulset/mongo --timeout=180s
kubectl --context kind-setline -n setline rollout status deployment/catalog deployment/workouts deployment/gateway --timeout=180s
kubectl --context kind-setline -n setline get pods,svc,pvc
kubectl --context kind-setline -n setline port-forward service/gateway 8081:3000
```

Откройте [http://localhost:8081](http://localhost:8081) и оставьте терминал с `port-forward` открытым. Docker Compose можно запускать одновременно на порту 8080. У каждого варианта собственная база данных.

В Kubernetes Gateway, каталог и сервис тренировок работают как три Deployment. Внутренние Service позволяют обращаться к ним по именам `gateway`, `catalog` и `workouts`. MongoDB работает как StatefulSet с томом `data-mongo-0`, который сохраняет записи при пересоздании Pod. В локальном кластере kind данные хранятся внутри его узла.

Для обновления приложения пересоберите и загрузите образ, затем перезапустите Deployment:

```powershell
docker build --provenance=false -t setline:local .
kind load docker-image setline:local --name setline
kubectl --context kind-setline -n setline rollout restart deployment/catalog deployment/workouts deployment/gateway
```

## Структура проекта

- `web/` — HTML, CSS и JavaScript. В браузере `model.js` обращается к API, `view.js` отображает экраны, `controller.js` связывает данные с действиями пользователя.
- `src/gateway.ts` и `schema.graphql` — GraphQL API и раздача интерфейса. Gateway обращается к двум внутренним HTTP-сервисам.
- `src/catalog.ts` — каталог упражнений в базе `fitness_catalog`.
- `src/workouts.ts` — планы и результаты в базе `fitness_workouts`. В тренировке хранится снимок названия упражнения вместе с планом и фактом.
- `compose.yaml` — Gateway, два сервиса и MongoDB. Порт хоста открыт только для Gateway и только на локальном интерфейсе.
- `k8s/` — манифесты Kubernetes и список ресурсов для `kubectl apply -k k8s`.

## Jenkins

Создайте задание **Pipeline** с источником **Pipeline script from SCM**, укажите Git-репозиторий проекта и путь `Jenkinsfile`. Агенту Jenkins нужен доступ к Docker Engine и команде `docker compose`.

Пайплайн проверяет конфигурацию Compose, собирает образ, запускает отдельный тестовый стек и прогоняет сценарий через GraphQL. Тестовые контейнеры и их том удаляются после прогона. Локальный дневник использует другой Compose-проект.
