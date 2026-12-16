if [[ ! -z "${OAUTH2_ENABLED}" ]]
then
    sed -i "s|OAUTH2_ENABLED\\:!1|OAUTH2_ENABLED:${OAUTH2_ENABLED}|g" /usr/share/nginx/html/assets/*.js
fi

# Minifiers may emit string literals with double quotes, single quotes, or backticks.
if [[ ! -z "${API_URL}" ]]
then
    sed -i "s|API_URL\\:[\"'\`]http\\://127\\.0\\.0\\.1\\:8080[\"'\`]|API_URL:'${API_URL}'|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${OAUTH2_URL}" ]]
then
    sed -i "s|OAUTH2_URL\\:[\"'\`]http\\://127\\.0\\.0\\.1\\:8081[\"'\`]|OAUTH2_URL:'${OAUTH2_URL}'|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${OAUTH2_REALM}" ]]
then
    sed -i "s|OAUTH2_REALM\\:[\"'\`]top-realm[\"'\`]|OAUTH2_REALM:'${OAUTH2_REALM}'|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${OAUTH2_CLIENT_ID}" ]]
then
    sed -i "s|OAUTH2_CLIENT_ID\\:[\"'\`]top-frontend[\"'\`]|OAUTH2_CLIENT_ID:'${OAUTH2_CLIENT_ID}'|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${GDPR_NOTICE}" ]]
then
    sed -i "s|GDPR_NOTICE\\:!1|GDPR_NOTICE:${GDPR_NOTICE}|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${GDPR_POLICY_URL}" ]]
then
    sed -i "s|GDPR_POLICY_URL\\:void 0|GDPR_POLICY_URL:'${GDPR_POLICY_URL}'|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${SYSTEM_NOTICE}" ]]
then
    sed -i "s|SYSTEM_NOTICE\\:void 0|SYSTEM_NOTICE:'${SYSTEM_NOTICE}'|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${DOCUMENTS_ENABLED}" ]]
then
    sed -i "s|DOCUMENTS_ENABLED\\:!1|DOCUMENTS_ENABLED:${DOCUMENTS_ENABLED}|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${RAG_ENABLED}" ]]
then
    sed -i "s|RAG_ENABLED\\:!1|RAG_ENABLED:${RAG_ENABLED}|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${MAX_COMBINED_DOCUMENTS_UPLOAD}" ]]
then
    sed -i "s|MAX_COMBINED_DOCUMENTS_UPLOAD\\:[\"'\`]2MB[\"'\`]|MAX_COMBINED_DOCUMENTS_UPLOAD:'${MAX_COMBINED_DOCUMENTS_UPLOAD}'|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${ACCEPT_DOCUMENT_UPLOAD_TYPE}" ]]
then
    sed -i "s|ACCEPT_DOCUMENT_UPLOAD_TYPE\\:[\"'\`].txt[\"'\`]|ACCEPT_DOCUMENT_UPLOAD_TYPE:'${ACCEPT_DOCUMENT_UPLOAD_TYPE}'|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${TOP_PHENOTYPIC_QUERY_DOC_BASE_URL}" ]]
then
    sed -i "s|TOP_PHENOTYPIC_QUERY_DOC_BASE_URL\\:[\"'\`]https\\://onto-med\\.github\\.io/top-phenotypic-query/care/smith/top/top_phenotypic_query/c2reasoner[\"'\`]|TOP_PHENOTYPIC_QUERY_DOC_BASE_URL:'${TOP_PHENOTYPIC_QUERY_DOC_BASE_URL}'|g" /usr/share/nginx/html/assets/*.js
fi

if [[ ! -z "${QUERIES_ENABLED}" ]]
then
    sed -i "s|QUERIES_ENABLED\\:!1|QUERIES_ENABLED:${QUERIES_ENABLED}|g" /usr/share/nginx/html/assets/*.js
fi