import os
import boto3

account_id = os.environ["R2_ACCOUNT_ID"]
bucket_name = os.environ["R2_BUCKET_NAME"]
access_key = os.environ["R2_ACCESS_KEY_ID"]
secret_key = os.environ["R2_SECRET_ACCESS_KEY"]

s3 = boto3.client(
    "s3",
    endpoint_url=f"https://{account_id}.r2.cloudflarestorage.com",
    aws_access_key_id=access_key,
    aws_secret_access_key=secret_key,
    region_name="auto",
)

s3.upload_file(
    "scored_regions.json",
    bucket_name,
    "scored_regions.json",
    ExtraArgs={
        "ContentType": "application/json",
        "CacheControl": "public, max-age=900",
    },
)

print("Successfully uploaded scored_regions.json to R2.")