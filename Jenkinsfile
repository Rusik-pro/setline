pipeline {
    agent any

    options {
        disableConcurrentBuilds()
        timeout(time: 15, unit: 'MINUTES')
    }

    environment {
        COMPOSE_PROJECT_NAME = "fitness-diary-ci-${BUILD_NUMBER}"
        FITNESS_PORT = '0'
    }

    stages {
        stage('Check configuration') {
            steps {
                script { compose('config --quiet') }
            }
        }
        stage('Build and check source') {
            steps {
                script { compose('build gateway') }
            }
        }
        stage('Smoke test') {
            steps {
                script {
                    compose('up -d --wait --wait-timeout 120')
                    compose('exec -T gateway node scripts/smoke.mjs')
                }
            }
        }
    }

    post {
        failure {
            script { compose('logs --no-color', true) }
        }
        cleanup {
            script { compose('down -v --remove-orphans', true) }
        }
    }
}

def compose(String args, boolean allowFailure = false) {
    String command = "docker compose ${args}"
    if (isUnix()) {
        sh(script: command, returnStatus: allowFailure)
    } else {
        bat(script: command, returnStatus: allowFailure)
    }
}
