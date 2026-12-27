import json
import MySQLdb

# Conecte-se ao banco de dados
conn = MySQLdb.connect(host='localhost:3306', user='root', password='', db='sanema75_geojson')

# Abra o arquivo .geojson
with open('marcacoes.geojson', 'r') as f:
    # Converta o arquivo para um objeto JSON
    geojson = json.load(f)

    # Itere sobre as marcações
    for feature in geojson['features']:
        # Obtenha a geometria da marcação
        geometry = feature['geometry']

        # Obtenha as propriedades da marcação
        properties = feature['properties']

        # Insira a marcação no banco de dados
        conn.cursor().execute(
            'INSERT INTO marcacoes (wkt, endereco, rede, profundidade, lado, observacoes, distancia, data_de_inclusao, identificador) VALUES (%s, %s, %s, %s, %s, %s, %s, NOW(), %s)',
            (geometry['type'], geometry['coordinates'], properties['endereco'], properties['rede'], properties['profundidade'], properties['lado'], properties['observacoes'], properties['distancia'], properties['identificador']))

        # Confirme a operação
        conn.commit()

# Feche a conexão com o banco de dados
conn.close()
