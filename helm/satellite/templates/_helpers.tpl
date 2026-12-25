{{- define "mantle-satellite.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "mantle-satellite.fullname" -}}
{{- if .Values.fullnameOverride -}}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- $name := default .Chart.Name .Values.nameOverride -}}
{{- if contains $name .Release.Name -}}
{{- .Release.Name | trunc 63 | trimSuffix "-" -}}
{{- else -}}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" -}}
{{- end -}}
{{- end -}}
{{- end -}}

{{- define "mantle-satellite.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" -}}
{{- end -}}

{{- define "mantle-satellite.labels" -}}
helm.sh/chart: {{ include "mantle-satellite.chart" . }}
{{ include "mantle-satellite.selectorLabels" . }}
app.kubernetes.io/part-of: mantle
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/version: {{ include "mantle-satellite.imageTag" . | quote }}
{{- end -}}

{{- define "mantle-satellite.selectorLabels" -}}
app.kubernetes.io/name: {{ include "mantle-satellite.name" . }}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end -}}

{{- define "mantle-satellite.serviceAccountName" -}}
{{- if .Values.serviceAccount.create -}}
{{- default (include "mantle-satellite.fullname" .) .Values.serviceAccount.name -}}
{{- else -}}
{{- default "default" .Values.serviceAccount.name -}}
{{- end -}}
{{- end -}}

{{- define "mantle-satellite.imageTag" -}}
{{- default .Chart.AppVersion .Values.image.tag -}}
{{- end -}}

{{- define "mantle-satellite.imagePullPolicy" -}}
{{- if .Values.image.pullPolicy -}}
{{- .Values.image.pullPolicy -}}
{{- else if eq (include "mantle-satellite.imageTag" .) "latest" -}}
Always
{{- else -}}
IfNotPresent
{{- end -}}
{{- end -}}

{{- define "mantle-satellite.image" -}}
{{- printf "%s:%s" .Values.image.repository (include "mantle-satellite.imageTag" .) -}}
{{- end -}}

{{- define "mantle-satellite.secretName" -}}
{{- if .Values.secrets.existingSecret -}}
{{- .Values.secrets.existingSecret -}}
{{- else -}}
{{- include "mantle-satellite.fullname" . -}}
{{- end -}}
{{- end -}}

{{- define "mantle-satellite.serverUrl" -}}
{{- printf "wss://tunnel.%s.usemantle.io/v1/tunnels/connect" .Values.satellite.region -}}
{{- end -}}

{{- define "mantle-satellite.apiUrl" -}}
{{- printf "https://api.%s.usemantle.io" .Values.satellite.region -}}
{{- end -}}
